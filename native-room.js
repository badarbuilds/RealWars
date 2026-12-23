import { impacts } from "./impacts.js";
import * as T from "three";

// ARCore and WebGL use the same column-major OpenGL view and projection conventions.
export function nativeRoom(scene, ready) {
  const marks = impacts(scene);
  const camera = new T.PerspectiveCamera();
  camera.matrixAutoUpdate = false;
  const ring = new T.Mesh(
    new T.RingGeometry(0.14, 0.16, 48).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0x67efce, side: T.DoubleSide }),
  );
  ring.visible = false;
  scene.add(ring);
  const shadows = Array.from({ length: 5 }, () => {
    const mesh = new T.Mesh(
      new T.CircleGeometry(0.22, 32).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({
        color: 0x07111c,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
      }),
    );
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
  });
  const position = new T.Vector3(),
    rotation = new T.Quaternion();
  const started = performance.now();
  return {
    native: true,
    camera,
    position,
    rotation,
    placed: false,
    lost: true,
    place() {
      if (ring.visible) window.Spatial.place();
    },
    ground(i, g) {
      const s = shadows[i];
      s.visible = g.visible;
      s.position.set(g.position.x, position.y + 0.005, g.position.z);
      s.scale.setScalar(g.scale.x / 0.12);
    },
    update() {
      const state = JSON.parse(window.Spatial.read() || "{}");
      ring.visible = false;
      shadows.forEach((s) => (s.visible = false));
      this.lost = !state.tracking;
      marks.sync(this.lost ? [] : state.marks);
      if (this.lost)
        return performance.now() - started > 12000 && !this.placed
          ? "timeout"
          : "Point at a textured floor and pan slowly";
      camera.matrix.fromArray(state.view).invert();
      camera.matrix.decompose(camera.position, camera.quaternion, camera.scale);
      camera.updateMatrixWorld(true);
      camera.projectionMatrix.fromArray(state.projection);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      if (!state.point) return "Scan the floor at the far end of the room";
      position.fromArray(state.point);
      if (!state.placed) {
        ring.position.copy(position);
        ring.visible = true;
        return "Press FIRE to place the wave";
      }
      if (!this.placed) {
        this.placed = true;
        this.eye = camera.position.clone();
        this.distance = camera.position.distanceTo(position);
        rotation.setFromAxisAngle(
          new T.Vector3(0, 1, 0),
          Math.atan2(
            camera.position.x - position.x,
            camera.position.z - position.z,
          ),
        );
        ready();
      }
      return "";
    },
    close() {
      window.GameCamera.end();
      marks.dispose();
      for (const obj of [ring, ...shadows]) {
        obj.removeFromParent();
        obj.geometry.dispose();
        obj.material.dispose();
      }
      document.body.classList.remove("spatial");
    },
  };
}
