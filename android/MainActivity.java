package com.badarbuilds.realwars;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.*;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final int CAMERA = 1;
    private PermissionRequest pending;
    private WebView web;
    private LanBridge lan;
    private Gyro gyro;
    private RoomServer room;
    private boolean openingRoom;

    private void launchRoom() {
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(room.url()))
                .addCategory(Intent.CATEGORY_BROWSABLE).setPackage("com.android.chrome");
        try {
            startActivity(intent);
        } catch (ActivityNotFoundException noChrome) {
            try { startActivity(intent.setPackage(null)); }
            catch (ActivityNotFoundException noBrowser) {
                Toast.makeText(this, "Install Chrome for Room AR.", Toast.LENGTH_LONG).show();
            }
        }
    }

    private void openRoom() {
        if (openingRoom) return;
        if (room != null) { launchRoom(); return; }
        openingRoom = true;
        new Thread(new Runnable() {
            @Override public void run() {
                try {
                    final RoomServer server = new RoomServer(new RoomServer.Assets() {
                        @Override public InputStream open(String name) throws IOException {
                            return getAssets().open(name);
                        }
                    });
                    runOnUiThread(new Runnable() {
                        @Override public void run() {
                            openingRoom = false;
                            if (isDestroyed() || isFinishing()) { server.close(); return; }
                            room = server;
                            launchRoom();
                        }
                    });
                } catch (IOException e) {
                    runOnUiThread(new Runnable() {
                        @Override public void run() {
                            openingRoom = false;
                            Toast.makeText(MainActivity.this, "Room AR unavailable.", Toast.LENGTH_LONG).show();
                        }
                    });
                }
            }
        }, "room-start").start();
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
        setContentView(web);
        lan = new LanBridge(web, "https://" + HOST + "/index.html");
        web.addJavascriptInterface(lan, "Lan");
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
                if (local(uri) && "/open-room".equals(uri.getPath())) {
                    if (request.isForMainFrame() && request.hasGesture()) openRoom();
                    return true;
                }
                if (local(uri)) return !"/index.html".equals(uri.getPath());
                if (request.isForMainFrame() && request.hasGesture()
                        && "https".equals(uri.getScheme()) && uri.getHost() != null) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE));
                    } catch (ActivityNotFoundException e) {
                        Toast.makeText(MainActivity.this, "Install an HTTPS browser.", Toast.LENGTH_LONG).show();
                    }
                }
                return true;
            }

            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String path = uri.getPath();
                if (local(uri) && path != null && path.startsWith("/") && !path.contains("..")
                        && !path.contains("\\") && !path.startsWith("//")) {
                    String name = path.equals("/") ? "index.html" : path.substring(1);
                    String mime = RoomServer.mime(name);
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
        gyro.foreground(false);
        web.onPause();
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        web.onResume();
        gyro.foreground(true);
        immersive();
    }

    @Override protected void onStop() {
        lan.disconnect(true);
        super.onStop();
    }

    @Override protected void onDestroy() {
        lan.destroy();
        web.removeJavascriptInterface("Lan");
        if (pending != null) pending.deny();
        if (room != null) room.close();
        web.destroy();
        super.onDestroy();
    }
}
