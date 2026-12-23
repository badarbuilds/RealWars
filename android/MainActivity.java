package com.badarbuilds.realwars;

import android.Manifest;
import android.app.Activity;
import android.widget.FrameLayout;

import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.*;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final int CAMERA = 1;
    private PermissionRequest pending;
    private WebView web;
    private LanBridge lan;
    private Nearby nearby;
    private Gyro gyro;
    private Spatial spatial;
    private boolean asking, activeAR;

    private void reply(boolean granted) {
        asking = false;
        web.evaluateJavascript("window.cameraReply && window.cameraReply("+granted+")",null);
    }

    public final class GameCamera {
        @JavascriptInterface public void ask() {
            web.post(() -> {
                if (asking || isFinishing() || isDestroyed()) return;
                if (checkSelfPermission(Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED) reply(true);
                else {
                    asking = true;
                    requestPermissions(new String[]{Manifest.permission.CAMERA},CAMERA);
                }
            });
        }
        @JavascriptInterface public void begin() {
            web.post(() -> {
                if (isFinishing() || isDestroyed()) return;
                if (checkSelfPermission(Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED) {
                    web.evaluateJavascript("window.spatialError()",null);
                    return;
                }
                try {
                    activeAR=true;
                    spatial.start();
                } catch (Exception | LinkageError e) {
                    endAR();
                    web.evaluateJavascript("window.spatialError()",null);
                }
            });
        }
        @JavascriptInterface public void end() { web.post(() -> endAR()); }
    }

    private void endAR() {
        if (!activeAR) return;
        activeAR=false;
        spatial.stop();
    }

    static String mime(String path) {
        if (path.endsWith(".js") || path.endsWith(".mjs")) return "application/javascript";
        if (path.endsWith(".wasm")) return "application/wasm";
        if (path.endsWith(".json")) return "application/json";
        if (path.endsWith(".mp3")) return "audio/mpeg";
        if (path.endsWith(".wav")) return "audio/wav";
        if (path.endsWith(".bin")) return "application/octet-stream";
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".css")) return "text/css";
        String mime = java.net.URLConnection.guessContentTypeFromName(path);
        return mime != null ? mime : "application/octet-stream";
    }

    private static boolean local(Uri uri) {
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getAuthority());
    }

    @SuppressWarnings("deprecation") // Android 8–10 still uses system UI flags.
    private void immersive() {
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                controller.hide(WindowInsets.Type.systemBars());
            }
            return;
        }
        web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION);
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        gyro = new Gyro(this,web);
        FrameLayout container = new FrameLayout(this);
        web.setBackgroundColor(0x00000000);
        container.addView(web);
        setContentView(container);
        spatial = new Spatial(this,container,web);
        web.addJavascriptInterface(spatial,"Spatial");
        web.addJavascriptInterface(new GameCamera(),"GameCamera");
        lan = new LanBridge(web, "https://" + HOST + "/index.html");
        web.addJavascriptInterface(lan, "Lan");
        nearby = new Nearby(web, "https://" + HOST + "/index.html");
        web.addJavascriptInterface(nearby, "Nearby");
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                return !local(uri) || !"/index.html".equals(uri.getPath());
            }

            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String path = uri.getPath();
                if (local(uri) && path != null && path.startsWith("/") && !path.contains("..")
                        && !path.contains("\\") && !path.startsWith("//")) {
                    String name = path.equals("/") ? "index.html" : path.substring(1);
                    String mime = mime(name);
                    try {
                        return new WebResourceResponse(mime, null, 200, "OK",
                                Collections.singletonMap("Content-Security-Policy",
                                    "frame-src 'none'; object-src 'none'; base-uri 'none'"),
                                getAssets().open(name));
                    } catch (IOException ignored) { }
                }
                return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                        Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) {
                String[] resources = request.getResources();
                if (!local(request.getOrigin()) || pending != null || resources.length != 1
                        || !PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resources[0])) {
                    request.deny();
                } else if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                    request.grant(new String[]{ PermissionRequest.RESOURCE_VIDEO_CAPTURE });
                } else {
                    pending = request;
                    requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA);
                }
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest request) {
                if (pending == request) pending = null;
            }
        });
        immersive();
        web.loadUrl("https://" + HOST + "/index.html");
    }

    @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        super.onRequestPermissionsResult(code, names, results);
        if (code == CAMERA && asking) {
            reply(results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED);
            return;
        }
        if (code == CAMERA && pending != null) {
            PermissionRequest request = pending;
            pending = null;
            if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) {
                request.grant(new String[]{ PermissionRequest.RESOURCE_VIDEO_CAPTURE });
            } else request.deny();
        }
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused && web != null) immersive();
    }

    @Override protected void onPause() {
        if(activeAR){
            endAR();
            web.evaluateJavascript("window.spatialClosed && window.spatialClosed()",null);
        }
        gyro.foreground(false);
        web.onPause();
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        web.onResume();
        gyro.foreground(true);
        nearby.foreground(true);
        immersive();
    }

    @Override protected void onStop() {
        nearby.foreground(false);
        lan.disconnect(true);
        super.onStop();
    }

    @Override protected void onDestroy() {
        nearby.destroy();
        web.removeJavascriptInterface("Nearby");
        lan.destroy();
        web.removeJavascriptInterface("Lan");
        if (pending != null) pending.deny();
        endAR();
        web.destroy();
        super.onDestroy();
    }
}
