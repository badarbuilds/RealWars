package com.badarbuilds.realwars;

import android.app.Activity;
import android.graphics.Color;
import android.opengl.GLES11Ext;
import android.opengl.GLES20;
import android.opengl.GLSurfaceView;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.FrameLayout;

import com.google.ar.core.Anchor;
import com.google.ar.core.Camera;
import com.google.ar.core.Config;
import com.google.ar.core.Coordinates2d;
import com.google.ar.core.Frame;
import com.google.ar.core.HitResult;
import com.google.ar.core.Plane;
import com.google.ar.core.Pose;
import com.google.ar.core.Session;
import com.google.ar.core.TrackingState;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import java.util.ArrayDeque;
import java.util.Arrays;
import java.util.Iterator;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.microedition.khronos.egl.EGLConfig;
import javax.microedition.khronos.opengles.GL10;

/** ARCore owns the camera. The WebView composites transparent Three.js content above it. */
public final class Spatial {
    private static final int MAX_MARKS = 12;
    private static final String IDENTITY = "[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]";
    private static final String IDLE = "{\"view\":" + IDENTITY + ",\"projection\":" + IDENTITY
            + ",\"point\":null,\"placed\":false,\"tracking\":false,\"marks\":[]}";
    private final Activity activity;
    private final FrameLayout container;
    private final WebView web;
    private final AtomicBoolean placement = new AtomicBoolean();
    private final AtomicBoolean markRequested = new AtomicBoolean();
    private volatile String latest = IDLE;
    private GLSurfaceView surface;
    private Session session;
    private Renderer renderer;

    public Spatial(Activity activity, FrameLayout container, WebView web) {
        this.activity = activity;
        this.container = container;
        this.web = web;
    }

    @JavascriptInterface public String read() { return latest; }
    @JavascriptInterface public void place() { placement.set(true); }
    @JavascriptInterface public void mark() { markRequested.set(true); }

    // These lifecycle methods run only on the activity thread.
    public void start() {
        if (session != null) return;
        try {
            session = new Session(activity);
            Config config = new Config(session);
            config.setPlaneFindingMode(Config.PlaneFindingMode.HORIZONTAL_AND_VERTICAL);
            session.configure(config);
            session.resume();
            renderer = new Renderer(session);
            surface = new GLSurfaceView(activity);
            surface.setEGLContextClientVersion(2);
            surface.setRenderer(renderer);
            web.setBackgroundColor(Color.TRANSPARENT);
            container.addView(surface, 0, new FrameLayout.LayoutParams(-1, -1));
            surface.onResume();
        } catch (Exception | LinkageError error) {
            fail(error);
        }
    }

    private void fail(Throwable error) {
        Log.w("RealWars", "Native AR unavailable", error);
        stop();
        if (!activity.isFinishing() && !activity.isDestroyed()) {
            web.evaluateJavascript("window.spatialError()", null);
        }
    }

    public void stop() {
        if (surface != null) {
            // Wait for outstanding ARCore calls before releasing its camera and anchor.
            surface.onPause();
            container.removeView(surface);
            surface = null;
        }
        if (renderer != null) {
            if (renderer.anchor != null) renderer.anchor.detach();
            while (!renderer.marks.isEmpty()) renderer.marks.removeFirst().detach();
        }
        renderer = null;
        if (session != null) {
            final Session closing = session;
            session = null;
            try { closing.pause(); }
            catch (RuntimeException error) { Log.w("RealWars", "AR pause failed", error); }
            // Session.close can block for seconds on some phones.
            new Thread(new Runnable() {
                @Override public void run() { closing.close(); }
            }, "AR-release").start();
        }
        placement.set(false);
        markRequested.set(false);
        latest = IDLE;
    }

    private static FloatBuffer buffer() {
        return ByteBuffer.allocateDirect(8 * 4).order(ByteOrder.nativeOrder()).asFloatBuffer();
    }

    private static int shader(int type, String source) {
        int id = GLES20.glCreateShader(type);
        GLES20.glShaderSource(id, source);
        GLES20.glCompileShader(id);
        int[] ok = new int[1];
        GLES20.glGetShaderiv(id, GLES20.GL_COMPILE_STATUS, ok, 0);
        if (ok[0] == 0) throw new IllegalStateException(GLES20.glGetShaderInfoLog(id));
        return id;
    }

    private final class Renderer implements GLSurfaceView.Renderer {
        private final Session active;
        private final FloatBuffer quad = buffer();
        private final FloatBuffer uv = buffer();
        private final float[] view = new float[16], projection = new float[16];
        private int texture, program, position, texCoord, width, height, rotation = -1;
        private boolean failed, refresh = true;
        private Anchor anchor;
        private final ArrayDeque<Anchor> marks = new ArrayDeque<>(MAX_MARKS);
        private final float[] markMatrix = new float[16];

        Renderer(Session active) {
            this.active = active;
            quad.put(new float[]{-1,-1, 1,-1, -1,1, 1,1}).rewind();
        }

        private void report(final Throwable cause) {
            failed = true;
            web.post(new Runnable() {
                @Override public void run() {
                    if (renderer == Renderer.this) fail(cause);
                }
            });
        }

        @Override public void onSurfaceCreated(GL10 unused, EGLConfig config) {
            try {
                final int target = GLES11Ext.GL_TEXTURE_EXTERNAL_OES;
                int[] names = new int[1];
                GLES20.glGenTextures(1, names, 0);
                texture = names[0];
                GLES20.glBindTexture(target, texture);
                GLES20.glTexParameteri(target, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR);
                GLES20.glTexParameteri(target, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR);
                GLES20.glTexParameteri(target, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE);
                GLES20.glTexParameteri(target, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE);
                int vertex = shader(GLES20.GL_VERTEX_SHADER,
                        "attribute vec2 p, t; varying vec2 v; void main(){v=t; gl_Position=vec4(p,0.,1.);}");
                int fragment = shader(GLES20.GL_FRAGMENT_SHADER,
                        "#extension GL_OES_EGL_image_external : require\n"
                        + "precision mediump float; varying vec2 v; uniform samplerExternalOES image;"
                        + "void main(){gl_FragColor=texture2D(image,v);}");
                program = GLES20.glCreateProgram();
                GLES20.glAttachShader(program, vertex);
                GLES20.glAttachShader(program, fragment);
                GLES20.glLinkProgram(program);
                GLES20.glDeleteShader(vertex);
                GLES20.glDeleteShader(fragment);
                int[] ok = new int[1];
                GLES20.glGetProgramiv(program, GLES20.GL_LINK_STATUS, ok, 0);
                if (ok[0] == 0) throw new IllegalStateException(GLES20.glGetProgramInfoLog(program));
                position = GLES20.glGetAttribLocation(program, "p");
                texCoord = GLES20.glGetAttribLocation(program, "t");
                GLES20.glUseProgram(program);
                GLES20.glUniform1i(GLES20.glGetUniformLocation(program, "image"), 0);
                active.setCameraTextureName(texture);
                refresh = true;
            } catch (RuntimeException | LinkageError e) { report(e); }
        }

        @Override public void onSurfaceChanged(GL10 unused, int width, int height) {
            this.width = width;
            this.height = height;
            GLES20.glViewport(0, 0, width, height);
            refresh = true;
        }

        private void drawCamera(Frame frame) {
            if (refresh || frame.hasDisplayGeometryChanged()) {
                quad.rewind();
                uv.rewind();
                frame.transformCoordinates2d(Coordinates2d.OPENGL_NORMALIZED_DEVICE_COORDINATES,
                        quad, Coordinates2d.TEXTURE_NORMALIZED, uv);
                refresh = false;
            }
            quad.rewind();
            uv.rewind();
            GLES20.glUseProgram(program);
            GLES20.glActiveTexture(GLES20.GL_TEXTURE0);
            GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, texture);
            GLES20.glEnableVertexAttribArray(position);
            GLES20.glEnableVertexAttribArray(texCoord);
            GLES20.glVertexAttribPointer(position, 2, GLES20.GL_FLOAT, false, 0, quad);
            GLES20.glVertexAttribPointer(texCoord, 2, GLES20.GL_FLOAT, false, 0, uv);
            GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4);
        }

        private void markSurface(Frame frame) {
            for (HitResult hit : frame.hitTest(width * .5f, height * .5f)) {
                if (!(hit.getTrackable() instanceof Plane)) continue;
                Plane plane = (Plane) hit.getTrackable();
                if (plane.getTrackingState() != TrackingState.TRACKING
                        || !plane.isPoseInPolygon(hit.getHitPose())) continue;
                // The closest plane's hit pose has +Y along its surface normal.
                // Impact anchors are expendable; keep the arena if ARCore is at capacity.
                if (marks.size() == MAX_MARKS) marks.removeFirst().detach();
                try {
                    marks.addLast(hit.createAnchor());
                } catch (com.google.ar.core.exceptions.ResourceExhaustedException
                        | com.google.ar.core.exceptions.NotTrackingException unavailable) {
                    Log.w("RealWars", "Impact anchor unavailable", unavailable);
                }
                return;
            }
        }

        private String markPoses(boolean tracking) {
            if (marks.isEmpty()) return "[]";
            StringBuilder json = new StringBuilder("[");
            for (Iterator<Anchor> it = marks.iterator(); it.hasNext();) {
                Anchor mark = it.next();
                TrackingState state = mark.getTrackingState();
                if (state == TrackingState.STOPPED) {
                    it.remove();
                    mark.detach();
                } else if (tracking && state == TrackingState.TRACKING) {
                    mark.getPose().toMatrix(markMatrix, 0);
                    if (json.length() > 1) json.append(',');
                    json.append(Arrays.toString(markMatrix));
                }
            }
            return json.append(']').toString();
        }

        @SuppressWarnings("deprecation") // getDefaultDisplay also supports Android 8–10.
        @Override public void onDrawFrame(GL10 unused) {
            if (failed || width == 0 || height == 0) return;
            try {
                int next = activity.getWindowManager().getDefaultDisplay().getRotation();
                if (refresh || next != rotation) {
                    active.setDisplayGeometry(next, width, height);
                    rotation = next;
                    refresh = true;
                }
                Frame frame = active.update();
                if (frame.getTimestamp() == 0) return;
                drawCamera(frame);
                Camera camera = frame.getCamera();
                boolean tracking = camera.getTrackingState() == TrackingState.TRACKING;
                boolean placeNow = placement.getAndSet(false);
                boolean markNow = markRequested.getAndSet(false);
                if (anchor != null && anchor.getTrackingState() == TrackingState.STOPPED) {
                    anchor.detach();
                    anchor = null;
                }
                Pose point = null;
                if (tracking && anchor == null) {
                    for (HitResult hit : frame.hitTest(width * .5f, height * .5f)) {
                        if (!(hit.getTrackable() instanceof Plane)) continue;
                        Plane plane = (Plane) hit.getTrackable();
                        Pose candidate = hit.getHitPose();
                        if (plane.getTrackingState() != TrackingState.TRACKING
                                || plane.getType() != Plane.Type.HORIZONTAL_UPWARD_FACING
                                || !plane.isPoseInPolygon(candidate)
                                || candidate.ty() >= camera.getPose().ty()) continue;
                        point = candidate;
                        if (placeNow) anchor = hit.createAnchor();
                        break;
                    }
                }
                if (anchor != null) {
                    tracking &= anchor.getTrackingState() == TrackingState.TRACKING;
                    point = tracking ? anchor.getPose() : null;
                }
                if (tracking && markNow) markSurface(frame);
                camera.getViewMatrix(view, 0);
                camera.getProjectionMatrix(projection, 0, .04f, 50f);
                latest = "{\"view\":" + Arrays.toString(view)
                        + ",\"projection\":" + Arrays.toString(projection)
                        + ",\"marks\":" + markPoses(tracking)
                        + ",\"point\":" + (point == null ? "null" : Arrays.toString(point.getTranslation()))
                        + ",\"placed\":" + (anchor != null) + ",\"tracking\":" + tracking + "}";
            } catch (Exception | LinkageError e) { report(e); }
        }
    }
}
