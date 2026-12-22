import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { createHands, surfaceGrain } from "./hands.js";
import { guns } from "./arsenal.js";

// Stylized silhouette data in scene units: nose, fore-end, receiver width, finish.
// These proportions are tuned for a phone-sized viewport.
const profiles = [
  [1.23, 0.88, 0.19, 0x37414a],
  [1.28, 0.85, 0.185, 0x92502b],
  [1.16, 0.94, 0.19, 0x706858],
  [1.32, 1.02, 0.2, 0xb49b6c],
  [1.15, 0.7, 0.22, 0x696d4e],
  [1.08, 0.82, 0.2, 0x313836],
  [1.05, 0.82, 0.205, 0x383c40],
  [0.91, 0.76, 0.16, 0x272e35],
  [0.75, 0.63, 0.17, 0x806c4d],
  [0.94, 0.75, 0.19, 0x343738],
  [0.86, 0.68, 0.22, 0x3e4647],
  [0.79, 0.63, 0.18, 0xc0aa7e],
  [1.54, 0.94, 0.17, 0x874a29],
  [1.42, 0.91, 0.17, 0x363b40],
  [1.39, 1, 0.19, 0x363f47],
  [1.72, 0.98, 0.17, 0x7e765d],
  [1.68, 1.08, 0.19, 0x556147],
  [1.88, 1.19, 0.22, 0x655e52],
  [1.47, 1.02, 0.23, 0x5d6049],
  [1.68, 1.06, 0.22, 0x83512c],
  [0.48, 0.4, 0.135, 0x35383c],
  [0.52, 0.47, 0.13, 0x7c8283],
  [0.62, 0.52, 0.165, 0xb9a073],
];

export function createWeapon(index = 0, options = {}) {
  const { category } = guns[index];
  const [nose, front, width, finish] = profiles[index],
    half = width / 2;
  const pistol = category === "Pistol",
    shotgun = category === "Shotgun",
    sniper = category === "Sniper",
    heavy = category === "LMG";
  const bullpup = [4, 5, 10].includes(index),
    wood = [1, 12, 19].includes(index);
  const scene = new T.Scene(),
    eye = new T.PerspectiveCamera(58, 1, 0.03, 30);
  const body = new T.Group(),
    cell = new T.Group();
  scene.add(body);
  body.add(cell);
  const key = new T.DirectionalLight(0xfff1d9, 2.35),
    rim = new T.DirectionalLight(0xc3d9ec, 1.38);
  key.position.set(-2, 3, 1);
  rim.position.set(2, 2, -4);
  scene.add(key, rim, new T.HemisphereLight(0xc8e6ff, 0x684532, 1.4));
  const grain = surfaceGrain();
  const alloy = (color, metalness = 0.46, roughness = 0.49) =>
    new T.MeshStandardMaterial({
      color,
      metalness,
      roughness,
      map: grain,
      bumpMap: grain,
      bumpScale: 0.0028,
    });
  const black = alloy(0x171f26, 0.3),
    graphite = alloy(0x394954),
    steel = alloy(0xa1afba, 0.7, 0.26),
    shell = alloy(finish, wood ? 0.06 : 0.32),
    brass = alloy(0xc59146, 0.63);
  const cyan = new T.MeshBasicMaterial({ color: 0xffcb69 });
  // Batch static components by material for mobile GPUs.
  const batches = new Map();
  function part(geometry, material, x, y, z, rx = 0, rz = 0) {
    geometry.rotateX(rx);
    geometry.rotateZ(rz);
    geometry.translate(x, y, z);
    // Object-space grain projection keeps scratches consistently sized across parts.
    const p = geometry.attributes.position,
      uv = geometry.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      uv.setXY(
        i,
        2.8 * (p.getZ(i) + 0.67 * p.getX(i)),
        2.8 * (p.getY(i) - 0.58 * p.getX(i)),
      );
    }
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
  const rear = pistol ? 0.105 : bullpup ? 0.28 : 0.14;
  const slide = [2, 3, 17, 20, 21, 22].includes(index) ? shell : graphite;
  const magZ = bullpup
    ? 0.257
    : pistol || index === 8
      ? 0
      : heavy
        ? -0.31
        : -0.275;
  const magY = heavy ? -0.245 : -0.235;
  const magAngle = index === 1 ? 0.33 : bullpup ? 0.06 : -0.12;
  const stockEnd = options.stock ? 0.69 : bullpup ? 0.41 : pistol ? 0.11 : 0.56;
  const barrelEnd = nose + (options.muzzle ? 0.31 : 0);

  // Upper, lower, grip and guard.
  const receiver = pistol ? front : 0.425;
  block(
    slide,
    0,
    0.018,
    (rear - receiver) / 2,
    width,
    pistol ? 0.13 : 0.165,
    receiver + rear,
    index === 1 || index === 7 ? 0.055 : 0.019,
  );
  block(
    [4, 5, 9, 10, 11, 15, 16, 20].includes(index) ? shell : black,
    0,
    -0.084,
    (rear - receiver) / 2,
    width * 0.96,
    0.115,
    receiver + rear,
    0.014,
  );
  block(
    index === 21 ? alloy(0x743719, 0.07) : black,
    0,
    -0.213,
    0.035,
    0.123,
    0.325,
    0.158,
    0.018,
    -0.22,
  );
  block(black, 0, -0.236, -0.108, 0.05, 0.021, 0.19);
  block(black, 0, -0.182, -0.186, 0.05, 0.12, 0.025);
  block(steel, 0, -0.167, -0.089, 0.023, 0.068, 0.018, 0.005, 0.28);
  for (let j = 0; j < 6; j++)
    block(graphite, 0, -0.33 + j * 0.032, 0.141 - j * 0.007, 0.1, 0.012, 0.017);
  for (const side of [-1, 1]) {
    const x = side * half;
    for (let j = 0; j < (pistol ? 7 : 4); j++)
      block(
        black,
        x,
        0.021,
        rear - 0.031 - j * 0.015,
        0.009,
        0.085,
        0.007,
        0.002,
        -0.13,
      );
    for (const z of [-0.32, -0.13, 0.022])
      part(
        new T.CylinderGeometry(0.012, 0.012, 0.009, 8),
        steel,
        x,
        -0.051,
        z,
        0,
        Math.PI / 2,
      );
    block(black, x, 0.029, -0.195, 0.01, 0.051, 0.203);
    block(graphite, x * 1.065, 0.029, -0.174, 0.01, 0.036, 0.133);
    block(steel, x * 1.12, 0.035, -0.22, 0.014, 0.019, 0.038);
    if (!pistol) {
      for (let i = 0; i < 3; i++)
        block(steel, x * 1.025, -0.033, -0.12 - i * 0.021, 0.003, 0.005, 0.015);
      block(black, x * 0.97, -0.108, -0.274, 0.017, 0.031, 0.109);
    }
    if (!pistol)
      block(graphite, x, -0.096, -0.05, 0.022, 0.033, 0.08, 0.008, -0.23);
  }

  // Broad family-specific shapes remain visible in the side preview.
  if (!pistol) {
    tube(black, -(nose + 0.35) / 2, shotgun ? 0.046 : 0.034, nose - 0.35);
    tube(graphite, -nose + 0.052, 0.051, 0.11);
    if (index === 17) {
      block(black, 0, 0, -nose + 0.044, 0.202, 0.133, 0.182);
      for (const side of [-1, 1])
        for (let k = 0; k < 2; k++)
          block(
            steel,
            side * 0.103,
            0,
            -nose + 0.014 + k * 0.061,
            0.006,
            0.076,
            0.026,
          );
    }
    const mid = -(front + 0.395) / 2,
      length = front - 0.395;
    if (shotgun) {
      tube(graphite, -(nose + 0.28) / 2, 0.04, nose - 0.49, -0.092);
      block(shell, 0, -0.078, mid, width, 0.145, length, 0.043);
      for (let j = 0; j < 13; j++)
        block(
          index === 12 ? shell : black,
          0,
          -0.084,
          -front + 0.033 + (j * (length - 0.05)) / 13,
          width + 0.012,
          0.144,
          0.013,
          0.006,
        );
      if (index === 14)
        for (let j = 0; j < 9; j++)
          tube(black, -front + 0.027 + j * 0.058, 0.069, 0.036);
    } else if (index === 0 || index === 7) {
      tube(shell, mid, 0.097, length);
      for (let j = 0; j < 12; j++)
        tube(black, -front + 0.02 + (length * j) / 12, 0.102, 0.017);
    } else {
      block(
        shell,
        0,
        sniper && index !== 17 ? -0.075 : -0.016,
        mid,
        width,
        index === 15 || index === 16 ? 0.135 : 0.191,
        length,
        wood ? 0.045 : 0.024,
      );
      for (const side of [-1, 1])
        for (let j = 0; j < Math.floor(length / 0.055); j++) {
          block(
            wood ? shell : black,
            side * half,
            -0.015,
            -front + 0.039 + j * 0.055,
            0.009,
            0.033,
            0.034,
            0.004,
          );
        }
    }
    if (index === 1 || index === 19) tube(graphite, -0.79, 0.031, 0.48, 0.067);
    if (index === 4 || index === 8)
      block(black, 0, -0.212, -front + 0.101, 0.096, 0.241, 0.11, 0.019, 0.16);
    if (index === 11)
      block(shell, 0, -0.236, -0.26, 0.183, 0.284, 0.244, 0.033, -0.16);
    if (index === 10) {
      block(shell, 0, -0.15, -0.35, 0.185, 0.228, 0.383, 0.055);
      block(alloy(0x755840), 0, 0.123, -0.147, 0.156, 0.069, 0.697, 0.026);
      for (let j = 0; j < 15; j++)
        block(brass, -0.079, 0.122, -0.44 + j * 0.04, 0.006, 0.04, 0.018);
    }
    if (sniper || heavy) {
      block(graphite, 0, -0.117, -front + 0.052, width + 0.023, 0.107, 0.066);
      for (const side of [-1, 1])
        block(
          black,
          side * 0.084,
          -0.151,
          -front + 0.17,
          0.032,
          0.048,
          0.529,
          0.011,
          0.073,
        );
      if (sniper && index !== 17) {
        block(steel, 0.13, 0.01, -0.075, 0.129, 0.032, 0.034);
        part(new T.SphereGeometry(0.039, 12, 8), black, 0.195, 0.01, -0.075);
      }
    }
  }
  if (options.muzzle) {
    tube(black, -nose - 0.145, 0.069, 0.33);
    for (let j = 0; j < 6; j++)
      tube(graphite, -nose - 0.026 - j * 0.045, 0.073, 0.011);
  }

  // Stock styles and cheek pads.
  if (!pistol || options.stock) {
    const span = stockEnd - rear,
      z = (rear + stockEnd) / 2;
    if (options.stock) {
      tube(steel, z, 0.05, span);
      block(graphite, 0, -0.038, stockEnd - 0.127, 0.149, 0.177, 0.258, 0.018);
      block(black, 0, 0.059, stockEnd - 0.139, 0.163, 0.046, 0.237, 0.016);
      for (let j = 0; j < 5; j++)
        block(
          black,
          0,
          -0.062,
          stockEnd - 0.052 - j * 0.034,
          0.152,
          0.063,
          0.014,
        );
    } else if ([0, 2, 7, 8, 9, 11, 14, 17].includes(index)) {
      tube(black, z, 0.048, span);
      block(shell, 0, -0.062, stockEnd - 0.095, 0.134, 0.199, 0.19, 0.023);
      block(graphite, 0, -0.087, z, 0.064, 0.056, span, 0.008, 0.29);
    } else {
      block(shell, 0, -0.049, z, width * 0.93, 0.19, span + 0.019, 0.03, 0.171);
      block(
        shell,
        0,
        -0.12,
        stockEnd - 0.073,
        width * 0.91,
        0.173,
        0.145,
        0.023,
      );
    }
    block(black, 0, -0.086, stockEnd, 0.156, 0.273, 0.036, 0.015);
  }

  // Ventilated top rails, carry handles and open sight lines.
  if (!pistol && !wood && !shotgun) {
    const length = [2, 3, 6, 17].includes(index) ? front : 0.385;
    for (let j = 0; j < length / 0.042; j++)
      block(black, 0, 0.109, -j * 0.042, 0.113, 0.025, 0.026, 0.004);
  }
  const carry = [5, 6, 10].includes(index);
  if (carry) {
    for (const z of [-0.51, 0.035])
      block(shell, 0, 0.148, z, 0.107, 0.139, 0.049);
    block(shell, 0, 0.21, -0.238, 0.108, 0.035, 0.601);
  }
  const top = carry ? 0.226 : pistol ? 0.087 : 0.117;
  const axis =
    top + (options.sight ? 0.11 : sniper ? 0.112 : pistol ? 0.045 : 0.07);
  const ring = (m, z, r, thickness) => {
    part(new T.TorusGeometry(r, thickness, 8, 32), m, 0, axis, z);
  };
  if (options.sight || sniper) {
    block(black, 0, top + 0.015, -0.092, 0.155, 0.043, 0.242);
    if (sniper && !options.sight) {
      for (const z of [-0.418, -0.375, -0.249, -0.01, 0.078, 0.112])
        ring(black, z, 0.083, 0.012);
      part(
        new T.CylinderGeometry(0.081, 0.081, 0.519, 32, 1, true),
        graphite,
        0,
        axis,
        -0.153,
        Math.PI / 2,
      );
      part(
        new T.CylinderGeometry(0.031, 0.031, 0.067, 16),
        black,
        0,
        axis + 0.098,
        -0.109,
      );
      block(black, 0.091, axis, -0.109, 0.062, 0.049, 0.06);
    } else {
      for (const side of [-1, 1])
        block(graphite, side * 0.088, axis, -0.063, 0.026, 0.158, 0.081, 0.01);
      block(graphite, 0, axis + 0.079, -0.063, 0.2, 0.023, 0.081, 0.01);
      block(black, -0.083, top + 0.025, -0.105, 0.051, 0.036, 0.084);
      for (const side of [-1, 1])
        block(cyan, side * 0.087, axis, -0.019, 0.007, 0.021, 0.005);
    }
  } else {
    const post = pistol
      ? -front + 0.033
      : shotgun
        ? -nose + 0.06
        : carry
          ? -0.47
          : -front;
    block(black, 0, (axis - 0.012) / 2, post, 0.028, axis - 0.01, 0.031);
    block(cyan, 0, axis - 0.016, post + 0.011, 0.012, 0.016, 0.014);
    if ([0, 2, 7, 8, 18].includes(index)) {
      ring(graphite, 0.046, 0.044, 0.011);
      block(black, 0, top + 0.015, 0.046, 0.107, 0.039, 0.059);
    } else {
      for (const side of [-1, 1])
        block(
          black,
          side * 0.049,
          top + (axis - top) * 0.41,
          0.043,
          0.038,
          (axis - top) * 0.91,
          0.063,
        );
    }
  }

  for (const [m, geos] of batches) {
    body.add(new T.Mesh(mergeGeometries(geos), m));
    geos.forEach((g) => g.dispose());
  }
  batches.clear();
  if (!shotgun && index !== 10) {
    const w = heavy ? 0.3 : 0.111,
      h = heavy ? 0.242 : sniper ? 0.154 : 0.295,
      d = heavy ? 0.248 : pistol ? 0.136 : 0.157;
    const mag = new T.Mesh(
      new RoundedBoxGeometry(w, h, d, 1, 0.012),
      heavy ? shell : graphite,
    );
    cell.add(mag);
    for (let j = 0; j < 3; j++) {
      const rib = new T.Mesh(
        new RoundedBoxGeometry(w + 0.008, h * 0.81, 0.014, 1, 0.004),
        black,
      );
      rib.position.z = (j - 1) * d * 0.28;
      cell.add(rib);
    }
    if (index === 1) {
      const lip = new T.Mesh(
        new RoundedBoxGeometry(w + 0.012, 0.102, d, 1, 0.011),
        black,
      );
      lip.rotation.x = 0.28;
      lip.position.set(0, -0.159, -0.014);
      cell.add(lip);
    }
  }
  cell.rotation.x = magAngle;
  cell.position.set(0, magY, magZ);
  const { hands, support } = createHands({ front, pistol, shotgun, grain });
  body.add(hands);
  const burst = new T.Group();
  burst.position.z = -barrelEnd - 0.045;
  body.add(burst);
  const light = new T.PointLight(0xff9a38, 0, 1.4);
  burst.add(light);
  const pixels = new Uint8Array(64 * 64 * 4);
  for (let i = 0; i < 4096; i++) {
    const r = Math.hypot((i % 64) - 31.5, Math.floor(i / 64) - 31.5) / 32;
    pixels.set(
      [
        255,
        Math.max(74, 255 - 390 * r),
        Math.max(11, 231 - 490 * r),
        255 * Math.max(0, 1 - r) ** 3,
      ],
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
  function paint(renderer, aspect) {
    if (eye.aspect !== aspect) {
      eye.aspect = aspect;
      eye.updateProjectionMatrix();
    }
    const clear = renderer.autoClear;
    renderer.autoClear = false;
    try {
      renderer.clearDepth();
      renderer.render(scene, eye);
    } finally {
      renderer.autoClear = clear;
    }
  }
  return {
    dispose() {
      const materials = new Set();
      scene.traverse((node) => {
        if (node.isMesh) node.geometry.dispose();
        if (node.material) materials.add(node.material);
      });
      materials.forEach((m) => m.dispose());
      map.dispose();
      grain.dispose();
    },
    preview(renderer, now, aspect) {
      hands.visible = false;
      burst.visible = false;
      cell.position.set(0, magY, magZ);
      const span = stockEnd + barrelEnd;
      const yaw = Math.PI / 2 + 0.34 * Math.sin(now * 0.00077);
      body.rotation.set(0.095, yaw, -0.076);
      body.position.set(
        0.5 * (barrelEnd - stockEnd) * Math.sin(yaw),
        0.055,
        -Math.max(0.96, (1.14 * span) / aspect) +
          0.5 * (barrelEnd - stockEnd) * Math.cos(yaw),
      );
      paint(renderer, aspect);
    },
    draw(renderer, now, aspect, kick, reload, ads = 0) {
      hands.visible = true;
      const dip = Math.sin(Math.PI * reload),
        t = now * 0.001,
        scale = Math.min(1, aspect),
        sight = T.MathUtils.smoothstep(ads, 0, 1),
        hip = 1 - sight;
      // Center the open optic while leaving the front post below the reticle.
      body.position.set(
        hip * ((pistol ? 0.215 : 0.288) * scale + 0.005 * Math.cos(1.7 * t)),
        hip *
          ((pistol ? -0.2 : carry ? -0.408 : -0.292) +
            0.006 * Math.sin(2 * t)) -
          axis * sight -
          0.076 * dip,
        (pistol ? -0.816 : -0.895) + 0.072 * sight + 0.06 * kick,
      );
      body.rotation.set(
        (pistol ? 0.164 : 0.095) * hip +
          (0.09 - 0.06 * sight) * kick -
          0.13 * dip,
        (pistol ? 0.214 : 0.142) * scale * hip + 0.15 * dip,
        -0.093 * hip - 0.032 * kick + 0.72 * dip,
      );
      cell.position.set(0, magY - 0.4 * dip ** 3, magZ);
      support.rotation.z = -0.26 * dip;
      support.position.y = (shotgun ? -0.042 : 0) - 0.32 * dip;
      const flare = Math.max(0, (kick - 0.47) / 0.53);
      burst.visible = flare > 0 && !options.muzzle;
      burst.rotation.z = now * 0.035;
      burst.scale.setScalar(0.5 + 0.6 * flare);
      bloom.scale.setScalar(1.05 * flare);
      light.intensity = flare * 0.9;
      paint(renderer, aspect);
    },
  };
}
