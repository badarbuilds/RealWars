import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// A separate viewmodel camera keeps the tagger's scale independent of the world.
export function createWeapon() {
  const scene = new T.Scene(),
    eye = new T.PerspectiveCamera(58, 1, 0.03, 5);
  const body = new T.Group(),
    cell = new T.Group();
  scene.add(body);
  body.add(cell);
  const key = new T.DirectionalLight(0xfff1d9, 3.3),
    rim = new T.DirectionalLight(0x8adfff, 4);
  key.position.set(-2, 3, 1);
  rim.position.set(2, 2, -4);
  scene.add(key, rim, new T.HemisphereLight(0xc8e6ff, 0x684532, 1.4));
  const alloy = (color, metalness = 0.46, roughness = 0.34) =>
    new T.MeshStandardMaterial({ color, metalness, roughness });
  const black = alloy(0x171f26, 0.3),
    graphite = alloy(0x394954),
    steel = alloy(0xa1afba, 0.7, 0.26),
    bone = alloy(0xd5cdb7, 0.16),
    orange = alloy(0xf45418, 0.17);
  const cyan = new T.MeshBasicMaterial({ color: 0x60ffef });
  // Batch static components by material for mobile GPUs.
  const batches = new Map();
  function part(geometry, material, x, y, z, rx = 0, rz = 0) {
    geometry.rotateX(rx);
    geometry.rotateZ(rz);
    geometry.translate(x, y, z);
    if (!batches.has(material)) batches.set(material, []);
    batches
      .get(material)
      .push(geometry.index ? geometry.toNonIndexed() : geometry);
  }
  function block(m, x, y, z, w, h, d, r = 0.006, rx = 0) {
    part(new RoundedBoxGeometry(w, h, d, 1, r), m, x, y, z, rx);
  }
  const tube = (m, z, r, d, y = 0) =>
    part(new T.CylinderGeometry(r, r, d, 24), m, 0, y, z, Math.PI / 2);
  // Recessed emitter and ceramic shroud
  tube(black, -0.68, 0.082, 0.49);
  tube(orange, -0.85, 0.095, 0.14);
  tube(steel, -0.92, 0.082, 0.024);
  tube(black, -0.95, 0.064, 0.05);
  tube(cyan, -0.78, 0.086, 0.024);
  tube(graphite, -0.69, 0.112, 0.13);
  for (let i = 0; i < 5; i++) tube(black, -0.73 + i * 0.021, 0.117, 0.012);
  block(black, 0, -0.04, -0.23, 0.24, 0.26, 0.88, 0.034);
  block(bone, 0, 0.012, -0.425, 0.264, 0.19, 0.395, 0.026);
  block(graphite, 0, 0.018, -0.04, 0.258, 0.17, 0.4, 0.022);
  block(black, 0, -0.01, 0.158, 0.27, 0.214, 0.125, 0.025);
  block(orange, 0, 0, 0.094, 0.272, 0.207, 0.038, 0.011);
  for (const s of [-1, 1]) {
    block(graphite, s * 0.12, 0.067, -0.424, 0.035, 0.046, 0.324);
    for (let i = 0; i < 6; i++)
      block(
        black,
        s * 0.132,
        -0.003,
        -0.546 + i * 0.046,
        0.012,
        0.068,
        0.023,
        0.004,
        -0.29,
      );
    block(black, s * 0.132, 0.016, -0.085, 0.014, 0.119, 0.26);
    block(orange, s * 0.142, 0.003, -0.086, 0.016, 0.047, 0.212);
    for (const z of [-0.178, 0.01])
      part(
        new T.CylinderGeometry(0.012, 0.012, 0.012, 6),
        steel,
        s * 0.15,
        0.003,
        z,
        0,
        Math.PI / 2,
      );
    block(black, s * 0.1, -0.111, -0.43, 0.074, 0.073, 0.37, 0.016);
    block(steel, s * 0.097, 0.104, -0.46, 0.017, 0.015, 0.234);
  }
  // Upper cooling fins and open optic
  block(black, 0, 0.112, -0.27, 0.126, 0.024, 0.632);
  for (let i = 0; i < 11; i++)
    block(graphite, 0, 0.13, -0.558 + i * 0.033, 0.145, 0.022, 0.018, 0.003);
  block(orange, 0, 0.126, -0.018, 0.163, 0.036, 0.16);
  block(black, 0, 0.149, -0.018, 0.178, 0.034, 0.18);
  for (const s of [-1, 1]) {
    block(graphite, s * 0.071, 0.2, -0.042, 0.028, 0.11, 0.087, 0.008);
    block(cyan, s * 0.071, 0.198, 0.003, 0.007, 0.032, 0.004);
  }
  block(graphite, 0, 0.254, -0.042, 0.168, 0.022, 0.087);
  block(black, 0, 0.156, -0.55, 0.023, 0.06, 0.027);
  block(cyan, 0, 0.181, -0.532, 0.012, 0.015, 0.006);
  // Rear energy meter
  block(graphite, 0, 0.018, 0.22, 0.196, 0.082, 0.014);
  block(black, 0, 0.018, 0.229, 0.175, 0.065, 0.012);
  for (let i = -3; i <= 3; i++)
    block(cyan, i * 0.021, 0.018, 0.236, 0.013, 0.037, 0.004);
  for (const s of [-1, 1])
    part(
      new T.CylinderGeometry(0.01, 0.01, 0.009, 6),
      steel,
      s * 0.107,
      0.066,
      0.214,
      Math.PI / 2,
    );
  for (const [m, geos] of batches) {
    body.add(new T.Mesh(mergeGeometries(geos), m));
    geos.forEach((g) => g.dispose());
  }
  const battery = new T.Mesh(
    new RoundedBoxGeometry(0.145, 0.32, 0.17, 2, 0.022),
    graphite,
  );
  cell.add(battery);
  for (let j = 0; j < 4; j++) {
    const band = new T.Mesh(
      new RoundedBoxGeometry(0.15, 0.022, 0.18, 1, 0.004),
      j === 3 ? orange : black,
    );
    band.position.y = 0.08 - j * 0.06;
    cell.add(band);
  }
  cell.rotation.x = -0.18;
  const burst = new T.Group();
  burst.position.z = -1;
  body.add(burst);
  const light = new T.PointLight(0x59faff, 0, 1.4);
  burst.add(light);
  const pixels = new Uint8Array(64 * 64 * 4);
  for (let i = 0; i < 4096; i++) {
    const r = Math.hypot((i % 64) - 31.5, Math.floor(i / 64) - 31.5) / 32;
    pixels.set(
      [Math.max(50, 255 - 500 * r), 255, 255, 255 * Math.max(0, 1 - r) ** 3],
      i * 4,
    );
  }
  const map = new T.DataTexture(pixels, 64, 64);
  map.needsUpdate = true;
  map.magFilter = T.LinearFilter;
  const bloom = new T.Sprite(
    new T.SpriteMaterial({
      map,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  burst.add(bloom);
  for (let i = 0; i < 8; i++) {
    const spark = new T.Mesh(new T.OctahedronGeometry(1), cyan);
    const angle = (i * Math.PI) / 4;
    spark.scale.set(0.014, 0.1 + (i % 2) * 0.08, 0.015);
    spark.rotation.z = angle;
    spark.position.set(-Math.sin(angle) * 0.115, Math.cos(angle) * 0.115, 0);
    burst.add(spark);
  }
  return {
    draw(renderer, now, aspect, kick, reload, ads = 0) {
      if (eye.aspect !== aspect) {
        eye.aspect = aspect;
        eye.updateProjectionMatrix();
      }
      const dip = Math.sin(Math.PI * reload),
        t = now * 0.001,
        scale = Math.min(1, aspect),
        sight = T.MathUtils.smoothstep(ads, 0, 1),
        hip = 1 - sight;
      // Center the open optic while leaving the front post below the reticle.
      body.position.set(
        hip * (0.34 * scale + 0.005 * Math.cos(1.7 * t)),
        hip * (-0.347 + 0.006 * Math.sin(2 * t)) - 0.205 * sight - 0.076 * dip,
        -0.84 + 0.15 * sight + 0.075 * kick,
      );
      body.rotation.set(
        0.142 * hip + (0.09 - 0.06 * sight) * kick - 0.13 * dip,
        0.193 * scale * hip + 0.15 * dip,
        -0.05 * hip + 0.72 * dip,
      );
      cell.position.set(0, -0.24 - 0.4 * dip ** 3, -0.27);
      const flare = Math.max(0, (kick - 0.47) / 0.53);
      burst.visible = flare > 0;
      burst.rotation.z = now * 0.035;
      burst.scale.setScalar(0.5 + 0.6 * flare);
      bloom.scale.setScalar(1.05 * flare);
      light.intensity = flare * 0.9;
      const clear = renderer.autoClear;
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(scene, eye);
      renderer.autoClear = clear;
    },
  };
}
