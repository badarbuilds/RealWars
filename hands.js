import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

// Grain and worn streaks are generated locally, with a fixed seed to keep
// surface detail stable across loadout changes.
export function surfaceGrain() {
  let seed = 73;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const n = 256,
    data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const v = Math.round(
        193 +
          random() * 50 +
          10 * Math.sin(0.098 * y + 0.5 * Math.sin(0.2 * x)),
      );
      data.set([v, v, v, 255], (y * n + x) * 4);
    }
  for (let i = 0; i < 500; i++) {
    const a = random() * n,
      b = random() * n,
      s = random() - 0.5,
      length = 1 + random() ** 4 * 41;
    for (let j = 0; j < length; j++) {
      const v = random() < 0.28 ? 118 : 254;
      data.set([v, v, v, 255], (((b + j * s) & 255) * n + ((a + j) & 255)) * 4);
    }
  }
  const map = new T.DataTexture(data, n, n);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipMapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function createHands({ front, pistol, shotgun, grain }) {
  const hands = new T.Group(),
    support = new T.Group();
  hands.add(support);
  const fabric = (color, bumpScale = 0.003) =>
    new T.MeshStandardMaterial({
      color,
      roughness: 0.84,
      map: grain,
      bumpMap: grain,
      bumpScale,
    });
  const glove = fabric(0x49473f),
    pad = fabric(0x16191b, 0.0018),
    seam = fabric(0x777166),
    cloth = fabric(0x615d4d, 0.005),
    band = fabric(0x222629);
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const batches = new Map();
  function add(m, g) {
    if (!batches.has(m)) batches.set(m, []);
    batches.get(m).push(g.index ? g.toNonIndexed() : g);
  }
  function flush(group) {
    for (const [m, geos] of batches) {
      const geometry = mergeGeometries(geos);
      group.add(new T.Mesh(geometry, m));
      for (const g of geos) g.dispose();
    }
    batches.clear();
  }
  function oval(m, x, y, z, w, h, d, rx = 0, rz = 0) {
    const g = new T.SphereGeometry(1, 16, 10);
    add(m, g.scale(w, h, d).rotateX(rx).rotateZ(rz).translate(x, y, z));
  }
  // Sweep a tapered surface along the joints instead of stacking rigid rods.
  function sweep(m, points, radii, sides = 10, segments = 16) {
    const path = new T.CatmullRomCurve3(points.map((p) => V(...p)));
    const g = new T.TubeGeometry(path, segments, 1, sides, false);
    const pos = g.attributes.position;
    for (let j = 0; j <= segments; j++) {
      const u = j / segments,
        c = path.getPointAt(u),
        k = u * (radii.length - 1),
        l = Math.floor(k);
      const r = T.MathUtils.lerp(radii[l], radii[l + 1] ?? radii[l], k - l);
      for (let i = 0; i <= sides; i++) {
        const ix = j * (sides + 1) + i;
        const p = V()
          .fromBufferAttribute(pos, ix)
          .sub(c)
          .multiplyScalar(r)
          .add(c);
        pos.setXYZ(ix, p.x, p.y, p.z);
      }
    }
    g.computeVertexNormals();
    add(m, g);
  }
  function sleeve(wrist, elbow) {
    const axis = elbow.clone().sub(wrist).normalize();
    const q = new T.Quaternion().setFromUnitVectors(V(0, 1, 0), axis);
    function section(m, a, b, ra, rb) {
      const g = new T.CylinderGeometry(rb, ra, b - a, 24);
      g.translate(0, (a + b) / 2, 0)
        .applyQuaternion(q)
        .translate(...wrist.toArray());
      add(m, g);
    }
    section(glove, -0.064, 0.13, 0.111, 0.115);
    section(band, 0.027, 0.122, 0.119, 0.13);
    section(pad, 0.032, 0.044, 0.123, 0.124);
    section(pad, 0.108, 0.12, 0.132, 0.132);
    for (let i = 0; i < 14; i++)
      section(
        glove,
        0.046 + 0.004 * i,
        0.048 + 0.004 * i,
        0.123 + 0.00042 * i,
        0.123 + 0.00042 * i,
      );
    // A continuous tapered sleeve with localized diagonal fabric folds.
    const g = new T.CylinderGeometry(0.211, 0.125, 1.27, 36, 72, true);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const a = Math.atan2(pos.getX(i), pos.getZ(i));
      const y = pos.getY(i) + 0.75;
      const wave = Math.sin(
        y * 41 + 2.8 * Math.cos(a) + Math.sin(a * 3 + y * 13),
      );
      const crease = Math.pow(
        0.5 + 0.5 * Math.cos(y * 55 + 2 * Math.sin(2 * a - y * 5)),
        5,
      );
      const f =
        1 + 0.031 * Math.sin(a * 5 + y * 7) + 0.046 * wave - 0.058 * crease;
      pos.setXYZ(i, pos.getX(i) * f, y, pos.getZ(i) * f);
    }
    g.computeVertexNormals();
    add(cloth, g.applyQuaternion(q).translate(...wrist.toArray()));
    for (let i = 0; i < 40; i++) {
      const a = (i * Math.PI) / 20;
      add(
        seam,
        new T.BoxGeometry(0.011, 0.002, 0.003)
          .translate(0, 0.099, 0.13)
          .rotateY(a)
          .applyQuaternion(q)
          .translate(...wrist.toArray()),
      );
    }
  }
  // Right glove, gripping the rear handle.
  sleeve(V(0.146, -0.245, 0.17), V(0.57, -0.51, 0.82));
  oval(glove, 0.103, -0.239, 0.06, 0.091, 0.13, 0.154, -0.15);
  for (let i = 0; i < 3; i++) {
    const y = -0.244 - i * 0.061;
    sweep(
      glove,
      [
        [0.112, y, 0.04],
        [0.09, y, -0.052],
        [0.019, y, -0.086],
        [-0.062, y, -0.073],
        [-0.088, y, 0.012],
      ],
      [0.046, 0.039, 0.034, 0.029, 0.015],
    );
    oval(pad, -0.052, y, -0.07, 0.045, 0.031, 0.029);
  }
  sweep(
    glove,
    [
      [0.111, -0.175, 0.047],
      [0.117, -0.163, -0.092],
      [0.081, -0.173, -0.143],
      [0.021, -0.186, -0.123],
    ],
    [0.043, 0.034, 0.029, 0.014],
  );
  sweep(
    glove,
    [
      [0.091, -0.199, 0.124],
      [-0.028, -0.167, 0.129],
      [-0.098, -0.123, 0.042],
      [-0.1, -0.104, -0.062],
    ],
    [0.067, 0.055, 0.044, 0.018],
  );
  oval(pad, -0.107, -0.112, -0.026, 0.033, 0.035, 0.06);
  flush(hands);
  if (!pistol) {
    const z = -Math.min(0.8, front - 0.139),
      y = shotgun ? -0.042 : 0;
    support.position.set(0, y, z);
    sleeve(V(-0.211, -0.156, 0.172), V(-1.1, -0.56, 0.94));
    oval(glove, -0.109, -0.142, 0.041, 0.138, 0.083, 0.163, 0.15, -0.23);
    oval(glove, -0.155, -0.078, 0.05, 0.072, 0.111, 0.148, 0.34, 0.23);
    // Fingers curl underneath the fore-end and up the far side.
    for (let i = 0; i < 4; i++) {
      const d = -0.106 + i * 0.07;
      sweep(
        glove,
        [
          [-0.142, -0.13, d],
          [-0.059, -0.16, d],
          [0.063, -0.152, d],
          [0.118, -0.102, d],
          [0.119, -0.033 + i * 0.008, d],
          [0.099, -0.016 + i * 0.008, d],
        ],
        [0.051, 0.043, 0.039, 0.035, 0.032, 0.009],
      );
      oval(pad, -0.111, -0.179, d, 0.063, 0.022, 0.03, 0, -0.23);
    }
    // Thumb laid along the near side, with articulated rubber patches.
    sweep(
      glove,
      [
        [-0.191, -0.091, 0.111],
        [-0.184, -0.018, 0.057],
        [-0.158, 0.028, -0.037],
        [-0.13, 0.049, -0.125],
        [-0.119, 0.052, -0.169],
      ],
      [0.066, 0.064, 0.053, 0.041, 0.005],
    );
    oval(pad, -0.166, 0.057, -0.114, 0.031, 0.031, 0.055, 0.19);
    oval(pad, -0.207, 0.026, -0.021, 0.024, 0.037, 0.046, 0.35);
    for (let j = 0; j < 6; j++)
      oval(
        pad,
        -0.227,
        -0.038 - j * 0.013,
        0.061 + j * 0.006,
        0.012,
        0.008,
        0.069,
        0.23,
      );
    for (let j = 0; j < 9; j++) {
      oval(
        seam,
        -0.218,
        -0.084 + j * 0.012,
        0.126 - j * 0.007,
        0.003,
        0.004,
        0.003,
      );
    }
    const patch = new RoundedBoxGeometry(0.018, 0.067, 0.124, 2, 0.009);
    add(
      band,
      patch.rotateZ(-0.3).rotateX(0.21).translate(-0.228, -0.117, 0.079),
    );
    flush(support);
  }
  return { hands, support };
}
