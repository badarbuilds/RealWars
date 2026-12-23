import * as T from "three";

// A shared transparent scorch texture for the tracked impact planes.
export function impacts(scene) {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 128;
  const c = tile.getContext("2d");
  const fade = c.createRadialGradient(64, 64, 3, 64, 64, 62);
  fade.addColorStop(0, "#120f0cff");
  fade.addColorStop(0.27, "#261909ee");
  fade.addColorStop(0.43, "#be8456bb");
  fade.addColorStop(0.54, "#32221b99");
  fade.addColorStop(1, "#39271900");
  c.fillStyle = fade;
  c.fillRect(0, 0, 128, 128);
  c.translate(64, 64);
  for (let i = 0; i < 17; i++) {
    c.rotate(2.4);
    c.fillStyle = i % 3 ? "#19110ec7" : "#f0c496c9";
    c.beginPath();
    c.moveTo(6, 0);
    c.lineTo(26 + (i % 5) * 7, i % 4);
    c.lineTo(14, 3);
    c.fill();
  }
  c.fillStyle = "#140f0c";
  c.beginPath();
  c.arc(0, 0, 13, 0, Math.PI * 2);
  c.fill();
  const map = new T.CanvasTexture(tile);
  map.colorSpace = T.SRGBColorSpace;
  const material = new T.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  });
  const geometry = new T.PlaneGeometry(0.14, 0.14).rotateX(-Math.PI / 2);
  const meshes = Array.from({ length: 12 }, () => {
    const m = new T.Mesh(geometry, material);
    m.visible = false;
    m.matrixAutoUpdate = false;
    scene.add(m);
    return m;
  });
  return {
    sync(poses = []) {
      meshes.forEach((m, i) => {
        const pose = poses[i];
        m.visible = pose?.length === 16 && pose.every(Number.isFinite);
        if (m.visible) {
          m.matrix.fromArray(pose);
          m.matrixWorldNeedsUpdate = true;
        }
      });
    },
    dispose() {
      meshes.forEach((m) => m.removeFromParent());
      geometry.dispose();
      material.dispose();
      map.dispose();
    },
  };
}
