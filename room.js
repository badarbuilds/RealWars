import * as T from "three";

// WebXR local-space coordinates are in metres. The reticle must hit a real
// upward-facing surface before a wave may start.
export async function openRoom({ hud, scene, ready, ended, render }) {
  if (!navigator.xr)
    throw Error("Room AR needs Chrome, ARCore and HTTPS or localhost.");
  const session = await navigator.xr.requestSession("immersive-ar", {
    requiredFeatures: ["hit-test", "dom-overlay"],
    optionalFeatures: ["anchors", "depth-sensing", "light-estimation"],
    depthSensing: {
      usagePreference: ["cpu-optimized"],
      dataFormatPreference: ["luminance-alpha", "float32"],
    },
    domOverlay: { root: hud },
  });
  let probe;
  const key = scene.children.find((n) => n.isDirectionalLight);
  const original = key.clone();
  if (
    session.requestLightProbe &&
    session.enabledFeatures?.includes("light-estimation")
  ) {
    session
      .requestLightProbe()
      .then((p) => (probe = p))
      .catch(() => {});
  }
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  const camera = new T.PerspectiveCamera(65, 1, 0.04, 50);
  const ring = new T.Mesh(
    new T.RingGeometry(0.13, 0.16, 48).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0x58ffca, side: T.DoubleSide }),
  );
  ring.matrixAutoUpdate = false;
  ring.visible = false;
  scene.add(ring);
  const position = new T.Vector3(),
    eye = new T.Vector3(),
    rotation = new T.Quaternion();
  let anchor,
    source,
    placed = false,
    place = false,
    closed = false;
  // Test each drone centre against the latest real surface depth. Keep the
  // measurement inside this XR frame, since XRDepthInformation expires.
  let depth;
  const viewMatrix = new T.Matrix4(),
    projection = new T.Matrix4(),
    point = new T.Vector3();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, "rgba(0,0,0,0.32)");
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new T.CanvasTexture(canvas);
  const geometry = new T.PlaneGeometry(0.75, 0.48).rotateX(-Math.PI / 2);
  const material = new T.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
  });
  const shadows = Array.from({ length: 5 }, () => {
    const m = new T.Mesh(geometry, material);
    m.visible = false;
    scene.add(m);
    return m;
  });
  const room = {
    lost: false,
    distance: 3,
    ground(i, g) {
      const shadow = shadows[i];
      if (depth && g.visible) {
        point.copy(g.position).applyMatrix4(viewMatrix);
        const metres = -point.z;
        point.applyMatrix4(projection);
        if (metres > 0 && Math.abs(point.x) < 1 && Math.abs(point.y) < 1) {
          const wall = depth.getDepthInMeters(
            (1 + point.x) / 2,
            (1 - point.y) / 2,
          );
          if (wall > 0 && wall + 0.17 < metres) g.visible = false;
        }
      }
      shadow.visible = g.visible;
      shadow.position.set(g.position.x, position.y + 0.01, g.position.z);
      shadow.scale.setScalar(g.scale.x / 0.12);
    },
    session,
    position,
    rotation,
    camera,
    renderer,
    get placed() {
      return placed;
    },
    place() {
      place = ring.visible;
    },
  };
  session.addEventListener(
    "end",
    () => {
      closed = true;
      key.position.copy(original.position);
      key.color.copy(original.color);
      key.intensity = original.intensity;
      anchor?.delete();
      source?.cancel();
      shadows.forEach((m) => m.removeFromParent());
      geometry.dispose();
      texture.dispose();
      material.dispose();
      ring.removeFromParent();
      ring.geometry.dispose();
      ring.material.dispose();
      renderer.setAnimationLoop(null);
      renderer.dispose();
      ended();
    },
    { once: true },
  );
  try {
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType("local");
    await renderer.xr.setSession(session);
    source = await session.requestHitTestSource({
      space: await session.requestReferenceSpace("viewer"),
    });
    renderer.setAnimationLoop((time, frame) => {
      if (!frame || closed) return;
      const ref = renderer.xr.getReferenceSpace(),
        viewer = frame.getViewerPose(ref);
      room.lost = !viewer || viewer.emulatedPosition === true;
      if (room.lost) {
        render(time, room, false);
        return;
      }
      eye.copy(viewer.transform.position);
      if (probe) {
        const light = frame.getLightEstimate(probe);
        if (light) {
          const { x, y, z } = light.primaryLightIntensity;
          const peak = Math.max(1, x, y, z);
          key.position.copy(light.primaryLightDirection).multiplyScalar(10);
          key.color.setRGB(x / peak, y / peak, z / peak);
          key.intensity = Math.min(4, peak);
        }
      }
      if (!placed) {
        const hit = frame.getHitTestResults(source)[0],
          pose = hit?.getPose(ref);
        ring.visible = false;
        if (pose) {
          ring.matrix.fromArray(pose.transform.matrix);
          ring.matrixWorldNeedsUpdate = true;
          position.copy(pose.transform.position);
          ring.visible =
            ring.matrix.elements[5] > 0.85 &&
            eye.distanceTo(position) > 1.2 &&
            eye.distanceTo(position) < 8;
          if (place && ring.visible) {
            room.eye = eye.clone();
            room.distance = eye.distanceTo(position);
            placed = true;
            ring.visible = false;
            rotation.setFromAxisAngle(
              new T.Vector3(0, 1, 0),
              Math.atan2(eye.x - position.x, eye.z - position.z),
            );
            if (hit.createAnchor)
              hit
                .createAnchor()
                .then((a) => {
                  if (closed) a.delete();
                  else anchor = a;
                })
                .catch(() => {});
            source.cancel();
            source = null;
            ready();
          }
        }
        place = false;
      } else if (anchor) {
        const pose = frame.getPose(anchor.anchorSpace, ref);
        if (pose) position.copy(pose.transform.position);
        else {
          room.lost = true;
          render(time, room, false);
          return;
        }
      }
      depth = null;
      if (
        placed &&
        frame.getDepthInformation &&
        session.enabledFeatures?.includes("depth-sensing")
      ) {
        const view = viewer.views[0];
        depth = frame.getDepthInformation(view);
        viewMatrix.fromArray(view.transform.inverse.matrix);
        projection.fromArray(view.projectionMatrix);
      }
      shadows.forEach((m) => (m.visible = false));
      render(time, room, ring.visible);
      renderer.render(scene, camera);
    });
    return room;
  } catch (e) {
    await session.end();
    throw e;
  }
}
