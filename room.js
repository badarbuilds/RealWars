import * as T from "three";

// WebXR local-space coordinates are in metres. The reticle must hit a real
// upward-facing surface before a wave may start.
export async function openRoom({ hud, scene, ready, ended, render }) {
  if (!navigator.xr)
    throw Error("Room AR needs Chrome, ARCore and HTTPS or localhost.");
  const session = await navigator.xr.requestSession("immersive-ar", {
    requiredFeatures: ["hit-test", "dom-overlay"],
    optionalFeatures: ["anchors"],
    domOverlay: { root: hud },
  });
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
  const room = {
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
      anchor?.delete();
      source?.cancel();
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
      if (!viewer) return;
      eye.copy(viewer.transform.position);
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
      }
      render(time, room, ring.visible);
      renderer.render(scene, camera);
    });
    return room;
  } catch (e) {
    await session.end();
    throw e;
  }
}
