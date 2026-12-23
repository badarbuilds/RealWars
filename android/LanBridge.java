package com.badarbuilds.realwars;

import android.net.ConnectivityManager;
import android.net.LinkAddress;
import android.net.LinkProperties;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.SocketException;
import java.util.Collections;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.net.SocketFactory;

/** Narrow interface for the packaged game. All networking stays off the UI thread. */
public final class LanBridge {
    private final WebView web;
    private final ConnectivityManager networks;
    private final String document;
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private int generation;
    private boolean active, destroyed;
    private LanGame game;

    LanBridge(WebView view, String url) {
        web = view;
        document = url;
        networks = web.getContext().getSystemService(ConnectivityManager.class);
    }

    private boolean trusted() {
        return !destroyed && document.equals(web.getUrl());
    }

    private void dispatch(String json) {
        if (trusted()) web.evaluateJavascript("window.onLanEvent && window.onLanEvent(" + json + ")", null);
    }

    @SuppressWarnings("deprecation")
    private Network wifi() {
        // Also find local Wi-Fi without Internet when cellular is the default.
        for (Network n : networks.getAllNetworks()) {
            NetworkCapabilities caps = networks.getNetworkCapabilities(n);
            if (caps != null && caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
                    && !caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) return n;
        }
        return null;
    }

    private InetAddress address(Network wifi) throws SocketException {
        if (wifi != null) {
            LinkProperties links = networks.getLinkProperties(wifi);
            if (links != null) for (LinkAddress link : links.getLinkAddresses()) {
                InetAddress ip = link.getAddress();
                if (ip instanceof Inet4Address && ip.isSiteLocalAddress()) return ip;
            }
        }
        // Hotspot host interfaces are often absent from ConnectivityManager.
        for (NetworkInterface net : Collections.list(NetworkInterface.getNetworkInterfaces())) {
            if (!net.getName().matches("(ap|swlan|wlan|wifi|softap|br_ap|eth).*")) continue;
            for (InetAddress ip : Collections.list(net.getInetAddresses()))
                if (ip instanceof Inet4Address && ip.isSiteLocalAddress()) return ip;
        }
        return null;
    }

    private void connect(final int size, final String code) {
        web.post(() -> {
            if (!trusted()) return;
            final int ticket = ++generation;
            active = true;
            io.execute(() -> {
                if (game != null) game.close();
                game = new LanGame(json -> web.post(() -> {
                    if (ticket == generation) dispatch(json);
                }));
                try {
                    Network network = wifi();
                    if (code == null) game.host(address(network), size);
                    else game.join(code, network == null ? SocketFactory.getDefault() : network.getSocketFactory());
                } catch (SocketException | SecurityException e) {
                    game.close();
                    web.post(() -> {
                        if (ticket == generation)
                            dispatch("{\"type\":\"error\",\"reason\":\"Check local network access.\"}");
                    });
                }
            });
        });
    }

    @JavascriptInterface public void host(int size) { connect(size, null); }
    @JavascriptInterface public void join(String code) { connect(0, code == null ? "" : code); }
    @JavascriptInterface public void start() {
        web.post(() -> {
            if (trusted() && active) io.execute(() -> game.start());
        });
    }
    @JavascriptInterface public void tag() {
        web.post(() -> {
            if (trusted() && active) io.execute(() -> game.tag());
        });
    }
    @JavascriptInterface public void leave() { web.post(() -> disconnect(false)); }

    void disconnect(boolean notify) {
        if (!active) return;
        ++generation;
        active = false;
        io.execute(() -> { if (game != null) game.close(); });
        if (notify) dispatch("{\"type\":\"error\",\"reason\":\"LAN session closed in background.\"}");
    }

    void destroy() {
        destroyed = true;
        disconnect(false);
        io.shutdown();
    }
}
