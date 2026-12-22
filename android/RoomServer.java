package com.badarbuilds.realwars;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

/** Local browser bridge. Serves only the game's build-time list of public files. */
final class RoomServer implements Closeable {
    interface Assets {
        InputStream open(String path) throws IOException;
    }
    private final Assets assets;
    private final Set<String> files = new HashSet<>();
    private final ServerSocket listener;
    private final String authority;
    private final Set<Socket> clients = Collections.synchronizedSet(new HashSet<Socket>());
    private final ThreadPoolExecutor workers = new ThreadPoolExecutor(
            4, 4, 30, TimeUnit.SECONDS, new ArrayBlockingQueue<Runnable>(12));

    RoomServer(Assets assets) throws IOException {
        this.assets = assets;
        try (BufferedReader input = new BufferedReader(
                new InputStreamReader(assets.open("room-files.txt"), StandardCharsets.UTF_8))) {
            String line;
            while ((line = input.readLine()) != null) files.add(line);
        }
        listener = new ServerSocket(0, 12, InetAddress.getByName("127.0.0.1"));
        authority = "127.0.0.1:" + listener.getLocalPort();
        workers.allowCoreThreadTimeOut(true);
        new Thread(new Runnable() {
            @Override public void run() { listen(); }
        }, "room-http").start();
    }

    String url() { return "http://" + authority + "/?roomar=1"; }

    static String mime(String path) {
        if (path.endsWith(".js") || path.endsWith(".mjs")) return "application/javascript";
        if (path.endsWith(".wasm")) return "application/wasm";
        if (path.endsWith(".json")) return "application/json";
        if (path.endsWith(".mp3")) return "audio/mpeg";
        if (path.endsWith(".wav")) return "audio/wav";
        if (path.endsWith(".bin")) return "application/octet-stream";
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".css")) return "text/css";
        String mime = URLConnection.guessContentTypeFromName(path);
        return mime != null ? mime : "application/octet-stream";
    }

    private void listen() {
        while (!listener.isClosed()) {
            try {
                final Socket client = listener.accept();
                clients.add(client);
                try {
                    workers.execute(new Runnable() {
                        @Override public void run() {
                            try { serve(client); }
                            catch (IOException ignored) { }
                            finally { release(client); }
                        }
                    });
                } catch (RejectedExecutionException busy) {
                    release(client);
                }
            } catch (IOException e) { close(); }
        }
    }

    private void release(Socket client) {
        clients.remove(client);
        try { client.close(); } catch (IOException ignored) { }
    }

    private void serve(Socket client) throws IOException {
        client.setSoTimeout(4000);
        BufferedInputStream input = new BufferedInputStream(client.getInputStream());
        OutputStream output = client.getOutputStream();
        StringBuilder header = new StringBuilder();
        int tail = 0;
        do {
            int next = input.read();
            if (next < 0 || header.length() >= 16384) return;
            header.append((char) next);
            tail = (tail << 8) | next;
        } while (tail != 0x0d0a0d0a);
        String[] lines = header.toString().split("\\r\\n");
        String[] request = lines[0].split(" ");
        int hosts = 0;
        for (String line : lines) {
            if (line.regionMatches(true, 0, "Host:", 0, 5)) {
                if (!line.substring(5).trim().equals(authority)) return;
                hosts++;
            }
        }
        if (hosts != 1 || request.length != 3 || !"GET".equals(request[0])) {
            error(output, "400 Bad Request");
            return;
        }
        String path = request[1].split("[?]", 2)[0];
        if (path.equals("/")) path = "/index.html";
        if (!path.startsWith("/") || !files.contains(path.substring(1))) {
            error(output, "404 Not Found");
            return;
        }
        try (InputStream file = assets.open(path.substring(1))) {
            String response = "HTTP/1.1 200 OK\r\nContent-Type: " + mime(path)
                    + "\r\nConnection: close\r\nX-Content-Type-Options: nosniff"
                    + "\r\nCross-Origin-Resource-Policy: same-origin\r\nX-Frame-Options: DENY"
                    + "\r\nCache-Control: no-store\r\n\r\n";
            output.write(response.getBytes(StandardCharsets.US_ASCII));
            byte[] buffer = new byte[32768];
            int n;
            while ((n = file.read(buffer)) != -1) output.write(buffer, 0, n);
        }
    }

    private void error(OutputStream out, String status) throws IOException {
        out.write(("HTTP/1.1 " + status + "\r\nConnection: close\r\n\r\n")
                .getBytes(StandardCharsets.US_ASCII));
    }

    @Override public void close() {
        try { listener.close(); } catch (IOException ignored) { }
        workers.shutdownNow();
        synchronized (clients) {
            for (Socket client : clients) {
                try { client.close(); } catch (IOException ignored) { }
            }
            clients.clear();
        }
    }
}
