package com.badarbuilds.realwars;

import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import java.io.IOException;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Consumer;

/** Opt-in discovery on trusted private LANs. Invitations carry no room codes.
 * Only a matched acceptance causes the host to unicast a room code. */
public final class Nearby {
    private final WebView web;
    private final String document;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private Session current;
    private String requested;
    private boolean visible, destroyed;

    Nearby(WebView view, String url) {
        web = view;
        document = url;
    }

    private boolean trusted() {
        return !destroyed && document.equals(web.getUrl());
    }

    private void post(Session session, String json) {
        web.post(() -> {
            if (trusted() && visible && current == session)
                web.evaluateJavascript("window.onNearbyEvent && window.onNearbyEvent(" + json + ")", null);
        });
    }

    @JavascriptInterface public void start(String nickname) {
        web.post(() -> {
            if (!trusted()) return;
            String value = clean(nickname);
            if (value.isEmpty()) value = clean(Build.MODEL);
            if (value.isEmpty()) value = "Player";
            if (value.equals(requested) && current != null && !current.stopped) return;
            requested = value;
            refresh();
        });
    }

    @JavascriptInterface public void stop() {
        web.post(() -> { requested = null; refresh(); });
    }

    private void schedule(Consumer<Protocol> action) {
        web.post(() -> {
            if (trusted() && current != null && !current.stopped)
                current.commands.offer(action);
        });
    }

    @JavascriptInterface public void invite(String peerId, String code) {
        schedule(p -> p.invite(peerId, code));
    }
    @JavascriptInterface public void accept(String invitation) {
        schedule(p -> p.answer(invitation, true));
    }
    @JavascriptInterface public void decline(String invitation) {
        schedule(p -> p.answer(invitation, false));
    }

    void foreground(boolean value) {
        if (value == visible) return;
        visible = value;
        refresh();
    }

    private void refresh() {
        if (current != null) current.stopped = true;
        current = null;
        if (visible && !destroyed && requested != null) {
            current = new Session(requested);
            worker.execute(current);
        }
    }

    void destroy() {
        destroyed = true;
        refresh();
        worker.shutdown();
    }

    private static String clean(String name) {
        if (name == null) return "";
        String safe = name.replaceAll("[^\\p{L}\\p{N}\\p{M} ._-]", "").trim();
        return safe.substring(0, Math.min(24, safe.length()));
    }

    private final class Session implements Runnable {
        final String nickname;
        final ConcurrentLinkedQueue<Consumer<Protocol>> commands = new ConcurrentLinkedQueue<>();
        volatile boolean stopped;

        Session(String nickname) { this.nickname = nickname; }

        @SuppressWarnings("deprecation")
        private void bindWifi(DatagramSocket socket) throws IOException {
            ConnectivityManager cm = web.getContext().getSystemService(ConnectivityManager.class);
            for (Network n : cm.getAllNetworks()) {
                NetworkCapabilities caps = cm.getNetworkCapabilities(n);
                if (caps != null && caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
                        && !caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) {
                    n.bindSocket(socket);
                    return;
                }
            }
            // A phone acting as the hotspot may have no upstream Wi-Fi network.
        }

        @Override public void run() {
            if (stopped) return;
            WifiManager.MulticastLock lock = null;
            try (DatagramSocket socket = new DatagramSocket(null)) {
                socket.setReuseAddress(true);
                socket.setBroadcast(true);
                bindWifi(socket);
                socket.bind(new InetSocketAddress(Protocol.PORT));
                socket.setSoTimeout(200);
                WifiManager manager = web.getContext().getApplicationContext().getSystemService(WifiManager.class);
                if (manager != null) {
                    lock = manager.createMulticastLock("RealWars:nearby");
                    lock.acquire();
                }
                List<InetAddress> targets = new ArrayList<>();
                for (NetworkInterface net : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                    if (!net.getName().matches("(ap|swlan|wlan|wifi|softap|br_ap|eth).*")) continue;
                    for (InterfaceAddress link : net.getInterfaceAddresses())
                        if (link.getAddress().isSiteLocalAddress() && link.getBroadcast() != null)
                            targets.add(link.getBroadcast());
                }
                if (targets.isEmpty()) targets.add(InetAddress.getByName("255.255.255.255"));
                Protocol protocol = new Protocol(nickname, (to, data) -> {
                    if (stopped) return;
                    byte[] bytes = data.getBytes(StandardCharsets.UTF_8);
                    for (InetAddress address : to == null ? targets : Collections.singletonList(to)) {
                        try { socket.send(new DatagramPacket(bytes, bytes.length, address, Protocol.PORT)); }
                        catch (IOException ignored) { /* Periodic retry handles dropped packets. */ }
                    }
                }, json -> post(this, json));
                post(this, "{\"type\":\"peers\",\"peers\":[]}");
                byte[] buf = new byte[384];
                while (!stopped) {
                    protocol.tick(System.nanoTime() / 1000000);
                    Consumer<Protocol> command;
                    while ((command = commands.poll()) != null) command.accept(protocol);
                    DatagramPacket packet = new DatagramPacket(buf, buf.length);
                    try { socket.receive(packet); }
                    catch (SocketTimeoutException idle) { continue; }
                    if (packet.getPort() == Protocol.PORT && packet.getLength() < buf.length)
                        protocol.receive(packet.getAddress(), new String(buf, 0, packet.getLength(),
                                StandardCharsets.UTF_8));
                }
            } catch (IOException | SecurityException e) {
                post(this, "{\"type\":\"error\",\"reason\":\"Nearby unavailable. Use a LAN room code.\"}");
            } finally {
                stopped = true;
                if (lock != null && lock.isHeld()) lock.release();
            }
        }
    }

    // A single worker owns every protocol mutation. Incoming packets are data,
    // never JavaScript. Names, tokens and codes use restricted character sets.
    static final class Protocol {
        static final int PORT = 41763;
        private static final String TOKEN = "[a-f0-9]{32}";
        private static final String CODE = "[0-9A-HJKMNP-TV-Z]{12}";
        interface Wire { void send(InetAddress to, String data); }
        private static String token() { return UUID.randomUUID().toString().replace("-", ""); }

        private final String id = token();
        private final String name;
        private final Wire wire;
        private final Consumer<String> event;
        private final Map<String, Peer> peers = new LinkedHashMap<>();
        private long now, nextBeacon;

        private static final class Peer {
            final InetAddress address;
            final String id, name;
            long seen, sentUntil, receivedUntil, retry;
            String outbound, inbound, code;
            boolean accepted, answered;
            Peer(InetAddress address, String id, String name) {
                this.address = address;
                this.id = id;
                this.name = name;
            }
        }

        Protocol(String name, Wire wire, Consumer<String> event) {
            this.name = name;
            this.wire = wire;
            this.event = event;
        }

        private void roster() {
            List<String> list = new ArrayList<>();
            for (Peer p : peers.values())
                list.add("{\"id\":\"" + p.id + "\",\"name\":\"" + p.name + "\"}");
            event.accept("{\"type\":\"peers\",\"peers\":[" + String.join(",", list) + "]}");
        }

        private void emit(String type, String key, Peer p, String extra) {
            event.accept("{\"type\":\"" + type + "\",\"id\":\"" + key + "\",\"name\":\""
                    + p.name + "\"" + extra + "}");
        }

        private void send(Peer p, String type, String payload) {
            wire.send(p.address, "RW2|" + id + "|" + p.id + "|" + type + "|" + payload);
        }

        void invite(String peer, String code) {
            Peer p = peers.get(peer);
            if (p == null || code == null || !code.matches(CODE)) {
                event.accept("{\"type\":\"error\",\"reason\":\"Check the player and LAN code.\"}");
                return;
            }
            if (p.outbound == null || !code.equals(p.code)) {
                p.outbound = token();
                p.code = code;
                p.sentUntil = now + 30000;
            }
            send(p, "offer", p.outbound);
            emit("sent", p.id, p, "");
        }

        void answer(String key, boolean accept) {
            for (Peer p : peers.values()) {
                if (p.inbound == null || !p.inbound.equals(key) || p.answered || p.receivedUntil <= now) continue;
                p.answered = true;
                p.accepted = accept;
                send(p, accept ? "yes" : "no", key);
                return;
            }
        }

        void tick(long time) {
            now = time;
            if (now >= nextBeacon) {
                wire.send(null, "RW2|" + id + "|*|hello|" + name);
                nextBeacon = now + 2000;
            }
            boolean changed = false;
            java.util.Iterator<Peer> it = peers.values().iterator();
            while (it.hasNext()) {
                Peer p = it.next();
                boolean gone = now - p.seen > 8500;
                if (p.outbound != null && (gone || now >= p.sentUntil)) {
                    emit("expired", p.id, p, "");
                    p.outbound = p.code = null;
                }
                if (p.inbound != null && (gone || now >= p.receivedUntil)) {
                    if (!p.answered || p.accepted) emit("expired", p.inbound, p, "");
                    p.inbound = null;
                }
                if (gone) { it.remove(); changed = true; continue; }
                if (now >= p.retry) {
                    if (p.outbound != null) send(p, "offer", p.outbound);
                    if (p.inbound != null && p.accepted) send(p, "yes", p.inbound);
                    p.retry = now + 1500;
                }
            }
            if (changed) roster();
        }

        void receive(InetAddress address, String data) {
            if (!(address instanceof Inet4Address) || !address.isSiteLocalAddress()) return;
            String[] f = data.split("\\|", -1);
            if (f.length != 5 || !f[0].equals("RW2") || !f[1].matches(TOKEN) || id.equals(f[1])) return;
            Peer p = peers.get(f[1]);
            if (p != null && !p.address.equals(address)) return;
            if (f[2].equals("*") && f[3].equals("hello")) {
                if (p == null) {
                    String value = clean(f[4]);
                    if (value.isEmpty() || peers.size() >= 32) return;
                    p = new Peer(address, f[1], value);
                    peers.put(p.id, p);
                    roster();
                    wire.send(address, "RW2|" + id + "|*|hello|" + name);
                }
                p.seen = now;
                return;
            }
            if (!id.equals(f[2]) || p == null) return;
            String key = f[4];
            if (f[3].equals("code")) {
                if (!p.accepted || p.inbound == null || now >= p.receivedUntil ||
                        !key.startsWith(p.inbound + ":")) return;
                String code = key.substring(33);
                if (!code.matches(CODE)) return;
                send(p, "done", p.inbound);
                p.accepted = false;
                emit("accepted", p.inbound, p, ",\"code\":\"" + code + "\"");
                return;
            }
            if (!key.matches(TOKEN)) return;
            if (f[3].equals("offer")) {
                if (key.equals(p.inbound)) {
                    if (p.answered && !p.accepted) send(p, "no", key);
                    return;
                }
                p.inbound = key;
                p.accepted = p.answered = false;
                p.receivedUntil = now + 30000;
                emit("invite", key, p, ",\"expiresIn\":30");
            } else if (key.equals(p.outbound) && now < p.sentUntil) {
                if (f[3].equals("yes")) send(p, "code", key + ":" + p.code);
                else if (f[3].equals("no") || f[3].equals("done")) {
                    if (f[3].equals("no")) emit("declined", p.id, p, "");
                    p.outbound = p.code = null;
                }
            }
        }
    }
}
