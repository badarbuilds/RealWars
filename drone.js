import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const alloy = new T.MeshStandardMaterial({
  vertexColors: true,
  metalness: 0.32,
  roughness: 0.42,
});
const lamps = new T.MeshBasicMaterial({ vertexColors: true });
const dark = 0x161e27,
  steel = 0x647883,
  silver = 0xc2d1d6,
  rubber = 0x080f15;
const tau = Math.PI * 2;
const finishes = [
  [0xe7e5d6, 0xff6130, 0x46f7ff],
  [0xb2bfc1, 0x108ba7, 0xffb338],
  [0xdb9731, 0x4b565f, 0x60ffe6],
  [0xa1ae8c, 0xf24d1e, 0xb0ff5a],
  [0x566074, 0xff3b19, 0xff532a],
];

// Bake static parts into vertex-coloured meshes. Each fan has its own pivot,
// and the alert lens keeps an independent material for the attack warning.
export function createDrone(i = 0) {
  const boss = i === 4;
  const [paint, trim, led] = finishes[i];
  const g = new T.Group(),
    rotors = [],
    body = [],
    lights = [],
    warning = [];
  function add(geo, color, x, y, z, batch = body) {
    geo.translate(x, y, z);
    geo.deleteAttribute("uv");
    const c = new T.Color(color),
      n = geo.attributes.position.count;
    const rgb = new T.BufferAttribute(new Float32Array(n * 3), 3);
    for (let k = 0; k < n; k++) rgb.setXYZ(k, c.r, c.g, c.b);
    geo.setAttribute("color", rgb);
    batch.push(geo.index ? geo.toNonIndexed() : geo);
  }
  function mesh(parts, mat) {
    const obj = new T.Mesh(mergeGeometries(parts), mat);
    obj.castShadow = obj.receiveShadow = mat === alloy;
    g.add(obj);
    return obj;
  }
  function block(color, x, y, z, w, h, d, angle = 0, batch = body, r = 0) {
    add(
      (r
        ? new RoundedBoxGeometry(w, h, d, 1, r)
        : new T.BoxGeometry(w, h, d)
      ).rotateZ(angle),
      color,
      x,
      y,
      z,
      batch,
    );
  }
  function lens(color, r, z, h, batch = body) {
    add(
      new T.CylinderGeometry(r, r, h, 24).rotateX(tau / 4),
      color,
      0,
      0,
      z,
      batch,
    );
  }
  function duct(x, y, z, r, tilt) {
    const casing = (points, color, batch = body) => {
      const outline = points.map(([u, v]) => new T.Vector2(u * r, v * r));
      add(
        new T.LatheGeometry(outline, 28).rotateX(tilt),
        color,
        x,
        y,
        z,
        batch,
      );
    };
    casing(
      [
        [0.84, 0.13],
        [0.84, -0.12],
        [0.94, -0.16],
        [1, -0.09],
        [1, 0.09],
        [0.96, 0.14],
        [0.84, 0.13],
      ],
      dark,
    );
    casing(
      [
        [1.004, -0.055],
        [1.004, 0.055],
      ],
      trim,
    );
    casing(
      [
        [0.96, 0.142],
        [0.85, 0.142],
      ],
      silver,
    );
    casing(
      [
        [0.839, 0.07],
        [0.839, -0.01],
      ],
      led,
      lights,
    );
    add(
      new T.CylinderGeometry(0.16 * r, 0.22 * r, r * 0.43, 12).rotateX(tilt),
      steel,
      x,
      y,
      z,
    );
    const blades = [];
    for (let k = 0; k < 6; k++) {
      const blade = new T.BoxGeometry(0.68 * r, 0.027 * r, 0.14 * r)
        .rotateX(0.31)
        .translate(0.48 * r, 0.04 * r, 0)
        .rotateY((k * tau) / 6);
      add(blade, k % 2 ? steel : dark, 0, 0, 0, blades);
    }
    const fan = mesh(blades, alloy);
    fan.position.set(x, y, z);
    fan.rotation.x = tilt;
    rotors.push(fan);
  }
  block(dark, 0, 0, -0.09, 1.23, 0.74, 1.02, 0, body, 0.16);
  block(paint, 0, 0.285, -0.07, 1.32, 0.32, 1.1, 0, body, 0.12);
  block(trim, 0, -0.32, -0.08, 1.14, 0.21, 0.95, 0, body, 0.08);
  block(steel, 0, 0.432, -0.15, 0.54, 0.066, 0.66);
  for (let j = 0; j < 6; j++)
    block(rubber, 0, 0.47, -0.37 + j * 0.083, 0.44, 0.02, 0.045);
  // Projecting camera pod with two concentric lens rings and a curved optic.
  lens(dark, 0.405, 0.42, 0.2);
  lens(silver, 0.364, 0.523, 0.033);
  lens(rubber, 0.337, 0.55, 0.06);
  add(new T.TorusGeometry(0.298, 0.018, 5, 28), 0xffffff, 0, 0, 0.59, warning);
  add(
    new T.SphereGeometry(0.254, 20, 12).scale(1, 1, 0.57),
    0xffffff,
    0,
    0,
    0.567,
    warning,
  );
  add(
    new T.SphereGeometry(0.066, 10, 6).scale(1, 0.45, 0.3),
    0xffefd6,
    -0.074,
    0.081,
    0.7,
    lights,
  );
  for (let s of [-1, 1]) {
    const armY = boss ? 0.04 : 0.11;
    block(steel, s * 0.97, armY, -0.04, 0.95, 0.135, 0.23, s * 0.16);
    block(
      paint,
      s * 0.76,
      armY + 0.046,
      -0.04,
      0.42,
      0.19,
      0.35,
      s * 0.16,
      body,
      0.045,
    );
    block(dark, s * 0.537, 0, 0.395, 0.27, 0.5, 0.19, s * 0.15, body, 0.06);
    block(trim, s * 0.526, 0.156, 0.492, 0.217, 0.116, 0.054, s * 0.15);
    block(led, s * 0.526, 0.156, 0.524, 0.15, 0.047, 0.016, s * 0.15, lights);
    for (let j = 0; j < 4; j++)
      block(
        steel,
        s * (0.525 + j * 0.01),
        0.032 - 0.055 * j,
        0.497,
        0.143,
        0.021,
        0.025,
        s * 0.15,
      );
    for (let y of [-0.27, 0.302])
      add(
        new T.CylinderGeometry(0.032, 0.032, 0.04, 6).rotateX(tau / 4),
        silver,
        s * 0.438,
        y,
        0.447,
      );
    // Landing runners, rear stabilizers and navigation lights.
    for (let z of [-0.31, 0.2])
      block(steel, s * 0.427, -0.42, z, 0.058, 0.306, 0.071, s * 0.51);
    block(rubber, s * 0.5, -0.555, -0.056, 0.102, 0.072, 0.84);
    block(
      paint,
      s * 0.455,
      0.452,
      -0.42,
      0.08,
      0.37 + (i % 2) * 0.12,
      0.28,
      -s * 0.34,
    );
    block(
      led,
      s * 0.524,
      0.621 + (i % 2) * 0.055,
      -0.42,
      0.085,
      0.048,
      0.285,
      -s * 0.34,
      lights,
    );
    if (boss) {
      duct(s * 1.36, 0.22, 0.49, 0.59, 0.4);
      duct(s * 1.31, 0.43, -0.77, 0.63, 0.4);
      block(steel, s * 1.32, 0.208, -0.18, 0.19, 0.18, 1.4);
      block(
        trim,
        s * 0.81,
        -0.173,
        0.164,
        0.255,
        0.825,
        0.52,
        -s * 0.34,
        body,
        0.06,
      );
      for (let j = 0; j < 3; j++)
        block(
          0xffffff,
          s * (0.744 + 0.049 * j),
          -0.36 + j * 0.139,
          0.435,
          0.156,
          0.057,
          0.048,
          -s * 0.34,
          warning,
        );
      block(
        paint,
        s * 0.55,
        0.566,
        -0.23,
        0.22,
        0.73,
        0.35,
        -s * 0.42,
        body,
        0.052,
      );
    } else {
      duct(s * 1.355, 0.24, -0.04, 0.602, 0.22 + i * 0.064);
    }
  }
  mesh(body, alloy);
  mesh(lights, lamps);
  const core = mesh(warning, new T.MeshBasicMaterial({ color: 0xff4211 }));
  return { g, i, rotors, core };
}
