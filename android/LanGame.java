package com.badarbuilds.realwars;

import java.io.Closeable;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import javax.net.SocketFactory;

/**
 * One local match. Only tag commands and bounded score snapshots cross the
 * private network. Phone zero keeps the authoritative clock and team scores.
 */
final class LanGame implements Closeable {
    interface Events { void send(String json); }

    private enum Event { WAIT, START, SCORE, END, LEFT, TIMEOUT, FULL }
    private static final String ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
    private static final int MAGIC = 0x52573101;
    private static final int TAG = 1;
    private final Events events;
    private final ScheduledExecutorService timer = Executors.newSingleThreadScheduledExecutor();
    private final List<Socket> sockets = new ArrayList<>();
    private final List<DataOutputStream> peers = new ArrayList<>();
    private final long[] lastTag = new long[6];
    private final int[] scores = new int[4];
    private ServerSocket listener;
    private DataOutputStream uplink;
    private String code;
    private int size, nonce;
    private boolean playing, closed;
    private long deadline;

    LanGame(Events events) { this.events = events; }

    private static boolean validSize(int n) {
        return n == 2 || n == 3 || n == 4 || n == 6;
    }

    // A room code contains the private IPv4 address, ephemeral TCP port and
    // a short per-room nonce. It is intended for friends on a trusted LAN.
    private String encode(InetAddress address, int port) {
        long n = 0;
        for (byte b : address.getAddress()) n = (n << 8) | (b & 255);
        n = (n << 28) | ((long) port << 12) | nonce;
        StringBuilder b = new StringBuilder();
        for (int shift = 55; shift >= 0; shift -= 5)
            b.append(ALPHABET.charAt((int)(n >>> shift) & 31));
        return b.toString();
    }

    private InetSocketAddress decode(String text) throws IOException {
        if (text == null) return null;
        code = text.toUpperCase(Locale.US).replace("-", "").replace(" ", "")
                .replace('O', '0').replace('I', '1').replace('L', '1');
        if (code.length() != 12) return null;
        long n = 0;
        for (int i = 0; i < 12; ++i) {
            int digit = ALPHABET.indexOf(code.charAt(i));
            if (digit < 0) return null;
            n = (n << 5) | digit;
        }
        nonce = (int)n & 4095;
        int port = (int)(n >>> 12) & 65535;
        byte[] ip = new byte[4];
        for (int i = 0; i < 4; i++) ip[i] = (byte)(n >>> (52 - 8 * i));
        InetAddress address = InetAddress.getByAddress(ip);
        if (!address.isSiteLocalAddress() || port < 1024) return null;
        return new InetSocketAddress(address, port);
    }

    synchronized void host(InetAddress address, int capacity) {
        if (closed) return;
        if (!validSize(capacity)) { error("Choose 2, 3, 4 or 6 players."); return; }
        if (!(address instanceof Inet4Address) || !address.isSiteLocalAddress()) {
            error("Connect to private Wi-Fi or turn on your hotspot first.");
            return;
        }
        try {
            size = capacity;
            nonce = new SecureRandom().nextInt(4096);
            listener = new ServerSocket(0, 8, address);
            code = encode(address, listener.getLocalPort());
            snapshot(Event.WAIT);
            timer.schedule(() -> expire(false), 180, TimeUnit.SECONDS);
            new Thread(this::accept, "lan-host").start();
        } catch (IOException | SecurityException e) {
            error("Cannot host. Check local network access.");
        }
    }

    private void accept() {
        while (!listener.isClosed()) {
            try {
                Socket s = listener.accept();
                if (!track(s)) continue;
                boolean joined = false;
                try {
                    s.setTcpNoDelay(true);
                    s.setSoTimeout(3000);
                    DataInputStream in = new DataInputStream(s.getInputStream());
                    if (in.readInt() != MAGIC || in.readUnsignedShort() != nonce) continue;
                    s.setSoTimeout(0);
                    joined = admit(s, in);
                } catch (IOException ignored) {
                    // A handshake interrupted before admission does not end the lobby.
                } finally {
                    if (!joined) drop(s);
                }
            } catch (IOException e) {
                if (!listener.isClosed()) error("Local network lost.");
                return;
            }
        }
    }

    private synchronized boolean track(Socket s) throws IOException {
        if (closed) { s.close(); return false; }
        sockets.add(s);
        return true;
    }

    private synchronized void drop(Socket s) {
        sockets.remove(s);
        try { s.close(); } catch (IOException ignored) { }
    }

    private synchronized boolean admit(Socket s, DataInputStream in) throws IOException {
        if (closed) return false;
        DataOutputStream out = new DataOutputStream(s.getOutputStream());
        if (playing || peers.size() + 1 >= size) {
            out.writeByte(Event.FULL.ordinal());
            return false;
        }
        peers.add(out);
        int id = peers.size();
        snapshot(Event.WAIT);
        new Thread(() -> {
            try {
                while (in.read() == TAG) score(id);
            } catch (IOException ignored) { }
            finish(Event.LEFT);
        }, "lan-player-" + id).start();
        return true;
    }

    void join(String text, SocketFactory factory) {
        try {
            InetSocketAddress destination = decode(text);
            if (destination == null) { error("Invalid LAN code. Enter all 12 characters."); return; }
            Socket socket = factory.createSocket();
            if (!track(socket)) return;
            socket.connect(destination, 5000);
            socket.setTcpNoDelay(true);
            socket.setSoTimeout(7000);
            DataOutputStream out = new DataOutputStream(socket.getOutputStream());
            out.writeInt(MAGIC);
            out.writeShort(nonce);
            synchronized (this) {
                if (closed) return;
                uplink = out;
            }
            new Thread(() -> receive(socket), "lan-scores").start();
        } catch (IOException | SecurityException e) {
            error("Cannot connect. Check the room code and shared Wi-Fi.");
        }
    }

    private void receive(Socket socket) {
        boolean connected = false;
        try {
            DataInputStream in = new DataInputStream(socket.getInputStream());
            while (true) {
                int type = in.readUnsignedByte();
                if (type >= Event.values().length) break;
                Event event = Event.values()[type];
                if (event == Event.FULL) { error("Room full."); return; }
                int capacity = in.readUnsignedByte(), count = in.readUnsignedByte();
                int id = in.readUnsignedByte(), team = in.readUnsignedByte(), me = in.readUnsignedByte(), them = in.readUnsignedByte();
                if (!validSize(capacity) || count < 1 || count > capacity || id >= count ||
                        team >= (capacity == 6 ? 2 : capacity) || me > 15 || them > 15) break;
                synchronized (this) {
                    if (closed) return;
                    connected = true;
                    playing = event == Event.START || event == Event.SCORE;
                    socket.setSoTimeout(playing ? 70000 : 190000);
                    emit(event, capacity, count, id, team, me, them);
                    if (event == Event.END || event == Event.LEFT || event == Event.TIMEOUT) {
                        close();
                        return;
                    }
                }
            }
        } catch (IOException ignored) { }
        error(connected ? "Host disconnected." : "Room unavailable. Check the code and Wi-Fi.");
    }

    synchronized void start() {
        if (closed || listener == null || playing || peers.size() + 1 != size) return;
        playing = true;
        deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(60);
        timer.schedule(() -> expire(true), 60, TimeUnit.SECONDS);
        snapshot(Event.START);
    }

    private synchronized void expire(boolean match) {
        if (playing == match) finish(match ? Event.END : Event.TIMEOUT);
    }

    private int side(int id) { return size == 6 ? id % 2 : id; }

    synchronized void tag() {
        if (closed || !playing) return;
        if (listener != null) score(0);
        else if (uplink != null) {
            try { uplink.writeByte(TAG); }
            catch (IOException e) { error("Host disconnected."); }
        }
    }

    private synchronized void score(int id) {
        long now = System.nanoTime();
        if (closed || !playing || now >= deadline ||
                (lastTag[id] != 0 && now - lastTag[id] < TimeUnit.MILLISECONDS.toNanos(650))) return;
        lastTag[id] = now;
        if (++scores[side(id)] >= 15) finish(Event.END);
        else snapshot(Event.SCORE);
    }

    private void snapshot(Event event) {
        int count = peers.size() + 1;
        for (int id = 0; id < count; id++) {
            int team = side(id), them = 0;
            for (int j = 0; j < scores.length; j++)
                if (j != team) them = Math.max(them, scores[j]);
            if (id == 0) emit(event, size, count, id, team, scores[team], them);
            else {
                try {
                    peers.get(id - 1).write(new byte[]{(byte)event.ordinal(), (byte)size,
                            (byte)count, (byte)id, (byte)team, (byte)scores[team], (byte)them});
                } catch (IOException ignored) {
                    // The corresponding reader observes the disconnect and ends this room.
                }
            }
        }
    }

    private void emit(Event event, int size, int count, int id, int team, int me, int them) {
        events.send("{\"type\":\"" + event.name().toLowerCase(Locale.US) + "\",\"size\":" + size
                + ",\"count\":" + count + ",\"id\":" + id + ",\"team\":" + team + ",\"me\":" + me
                + ",\"them\":" + them + ",\"code\":\"" + code + "\"}");
    }

    private synchronized void error(String reason) {
        if (closed) return;
        events.send("{\"type\":\"error\",\"reason\":\"" + reason + "\"}");
        close();
    }

    private synchronized void finish(Event event) {
        if (closed) return;
        snapshot(event);
        close();
    }

    @Override public synchronized void close() {
        if (closed) return;
        closed = true;
        timer.shutdownNow();
        if (listener != null) {
            try { listener.close(); } catch (IOException ignored) { }
        }
        while (!sockets.isEmpty()) drop(sockets.get(sockets.size() - 1));
        peers.clear();
    }
}
