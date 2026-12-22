import { createWeapon } from "./weapon.js";
import { effect } from "./audio.js";
const weapon = createWeapon();
let socket = null,
  waiting = false,
  opponent = 0;
import * as T from "three";
const $ = (s) => document.querySelector(s),
  video = $("video"),
  menu = $("main"),
  hud = $("#hud"),
  aim = $("#aim");
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(58, 1, 0.05, 120),
  renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
document.body.prepend(renderer.domElement);
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
scene.background = new T.Color(0xfed4ab);
scene.fog = new T.FogExp2(0xb8c7c9, 0.034);
scene.add(new T.HemisphereLight(0xe5f6ff, 0x998378, 1.65));
const sun = new T.DirectionalLight(0xffdeb2, 3);
sun.position.set(9, 14, -12);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, {
  left: -24,
  right: 24,
  top: 24,
  bottom: -24,
});
sun.shadow.bias = -0.0004;
scene.add(sun);
function box(parent, x, y, z, w, h, d, color, lit = false) {
  let m = new T.Mesh(
    new T.BoxGeometry(w, h, d),
    lit
      ? new T.MeshBasicMaterial({ color })
      : new T.MeshStandardMaterial({ color, roughness: 0.67, metalness: 0.25 }),
  );
  m.position.set(x, y, z);
  m.castShadow = !lit;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
const steel = 0x273846,
  orange = 0xf65821,
  white = 0xe6e3cd;
for (let i = -6; i <= 6; i++)
  for (let j = 0; j < 14; j++) {
    let c = (92 + Math.random() * 19) | 0;
    box(scene, i * 4, -3.12, 5 - j * 4, 3.98, 0.2, 3.98, c * 65793 + 0x00090e);
  }
for (let i = -12; i <= 12; i++) {
  let h = 4 + Math.random() * 18;
  box(scene, i * 4, h / 2 - 3, -48, 3.8, h, 6, steel);
  for (let j = 0; j < h - 2; j += 1.4)
    box(scene, i * 4, j - 1, -44.9, 3, 0.4, 0.1, 0x89afb3);
}
for (let s of [-1, 1]) {
  box(scene, s * 4, -3, -15, 0.12, 0.02, 36, 0xffad35);
  for (let i = 0; i < 7; i++) {
    let z = -i * 6;
    box(scene, s * 12, 3, z, 0.55, 13, 0.55, steel);
    box(scene, s * 10, 8, z, 6, 0.45, 0.5, steel).rotation.z = -s * 0.56;
    box(scene, s * 11.6, 3, z, 0.12, 3, 0.1, 0xbfffff, true);
    for (let j = 0; j < (i % 3 === 0 ? 2 : 1); j++) {
      let y = -1.56 + j * 2.95,
        col = (i + j + s + 1) % 2 ? 0xa73d1b : 0x245065;
      box(scene, s * 10, y, z, 3, 2.88, 5.8, col);
      for (let n = -8; n <= 8; n++)
        box(scene, s * 8.48, y, z + n * 0.32, 0.11, 2.7, 0.12, col);
      for (let n of [-1, 1])
        box(scene, s * 10 + n * 0.7, y, z + 2.94, 0.06, 2.7, 0.08, white);
    }
    box(scene, s * 4.5, -3, z, 0.6, 0.02, 0.2, white);
  }
}
for (let i = 0; i < 7; i++) box(scene, 0, 9.5, -6 * i, 25, 0.6, 0.6, steel);
for (let s of [-1, 1]) box(scene, s * 8, 9.85, -17, 10, 0.25, 42, steel);
const ar = new T.Scene();
ar.add(new T.HemisphereLight(0xfffaff, 0x797180, 2), sun.clone());
let zoom = false,
  ads = 0,
  origin = null;
const orientation = new T.Quaternion();
function motion(e) {
  if (mode !== "solo" || e.alpha == null || e.beta == null || e.gamma == null)
    return;
  const r = Math.PI / 180;
  orientation
    .setFromEuler(new T.Euler(e.beta * r, e.alpha * r, -e.gamma * r, "YXZ"))
    .multiply(
      new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -Math.PI / 2),
    )
    .multiply(
      new T.Quaternion().setFromAxisAngle(
        new T.Vector3(0, 0, 1),
        -(screen.orientation?.angle ?? window.orientation ?? 0) * r,
      ),
    );
  origin ??= orientation.clone().invert();
  camera.quaternion.copy(origin).multiply(orientation);
}
$("#ads").onclick = () => {
  zoom = !zoom;
  $("#ads").classList.toggle("active", zoom);
  move(innerWidth / 2, innerHeight / 2);
};
$("#solo").onclick = () => openCamera(null, true);
const drones = [],
  parts = [];
function drone(i) {
  let g = new T.Group();
  scene.add(g);
  box(g, 0, 0, 0, 1.36, 0.82, 0.94, steel);
  box(g, 0, 0.39, 0, 1.58, 0.17, 1, white);
  box(g, 0, -0.38, 0, 1.2, 0.13, 1, orange);
  let core = new T.Mesh(
    new T.SphereGeometry(0.34, 24, 16),
    new T.MeshBasicMaterial({ color: 0xff4211 }),
  );
  core.position.z = 0.48;
  g.add(core);
  box(g, 0, 0, 0.81, 0.3, 0.09, 0.04, 0xffefac, true);
  let rotors = [];
  for (let s of [-1, 1]) {
    box(g, s * 0.96, 0, 0, 0.8, 0.22, 0.34, white);
    box(g, s * 1.32, 0.1, 0, 0.32, 0.42, 0.32, orange);
    let ring = new T.Mesh(
      new T.TorusGeometry(0.57, 0.064, 8, 36),
      new T.MeshStandardMaterial({ color: steel }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(s * 1.32, 0.33, 0);
    g.add(ring);
    rotors.push(box(g, s * 1.32, 0.33, 0, 1.1, 0.055, 0.11, steel));
  }
  drones.push({ g, i, rotors, core });
}
for (let i = 0; i < 4; i++) drone(i);
let mode = "",
  hits,
  shots,
  health,
  rounds,
  reload,
  end,
  lastShot = 0,
  x = 0,
  y = 0,
  audio,
  locked = false,
  pending = false;
function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  move(innerWidth / 2, innerHeight / 2);
}
function move(a, b) {
  x = a;
  y = b;
  aim.style.left = x + "px";
  aim.style.top = y + "px";
}
onresize = resize;
resize();
function start(kind) {
  audio ??= new AudioContext();
  audio.resume();
  mode = kind;
  if (kind === "solo") window.addEventListener("deviceorientation", motion);
  for (const d of drones) (kind === "solo" ? ar : scene).add(d.g);
  move(innerWidth / 2, innerHeight / 2);
  lastShot = -1000;
  opponent = 0;
  hits = shots = reload = 0;
  rounds = 12;
  health = 100;
  end = performance.now() + 60000;
  drones.forEach((d) => {
    d.back = 0;
    d.fire = performance.now() + 5000 + d.i * 1300;
  });
  menu.style.display = "none";
  hud.style.display = "block";
  document.body.style.cursor = "none";
  video.hidden = mode === "range";
  locked = false;
}
$("#range").onclick = () => start("range");
$("#cam").onclick = () => openCamera();
$("#duel").onclick = () => {
  const code = prompt(
    "Both players enter the same 4–10 letter or digit room code",
  )
    ?.trim()
    .toUpperCase();
  if (!code) return;
  if (!/^[A-Z0-9]{4,10}$/.test(code)) {
    $("#info").textContent = "Use 4–10 letters or digits.";
    return;
  }
  if (!location.host) {
    $("#info").textContent = "Run npm start and open localhost on port 8080.";
    return;
  }
  openCamera(code);
};
function connect(code) {
  waiting = true;
  const peer = (socket = new WebSocket(
    (location.protocol === "https:" ? "wss://" : "ws://") +
      location.host +
      "/match?room=" +
      code,
  ));
  peer.onclose = (e) => {
    if (socket === peer)
      finish(e.reason || "Room unavailable. Check the server.");
  };
  peer.onmessage = (e) => {
    if (socket !== peer) return;
    const m = JSON.parse(e.data);
    if (m.type === "wait") return;
    if (m.type === "start") {
      waiting = false;
      end = performance.now() + 60000;
    }
    if (m.them > opponent) {
      effect(audio, "damage");
      hud.animate(
        [{ background: "#f303" }, { background: "transparent" }],
        350,
      );
    }
    hits = m.me;
    opponent = m.them;
    if (m.type === "end")
      finish(
        hits === opponent ? "Draw" : hits > opponent ? "Victory" : "Defeat",
      );
    if (m.type === "left" || m.type === "timeout")
      finish(m.type === "left" ? "Opponent left" : "Room timed out");
  };
}
async function openCamera(code, solo = false) {
  if (pending) return;
  pending = true;
  audio ??= new AudioContext();
  audio.resume();
  $("#range").disabled = true;
  try {
    if (solo && window.DeviceOrientationEvent?.requestPermission)
      await DeviceOrientationEvent.requestPermission().catch(() => {});
    video.srcObject = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" } },
      audio: false,
    });
    await video.play();
    start(solo ? "solo" : "tag");
    if (code) connect(code);
  } catch {
    stopVideo();
    $("#info").textContent =
      "Camera unavailable. Allow camera access on localhost or try the drone range.";
  } finally {
    pending = false;
    $("#range").disabled = false;
  }
}
function stopVideo() {
  video.srcObject?.getTracks().forEach((t) => t.stop());
  video.srcObject = null;
}
function finish(title) {
  if (socket) {
    title += " " + hits + "–" + opponent;
    socket.close();
    socket = null;
  }
  waiting = false;
  if (title.startsWith("Victory") || title === "Mission complete")
    effect(audio, "win");
  stopVideo();
  window.removeEventListener("deviceorientation", motion);
  camera.quaternion.identity();
  origin = null;
  zoom = false;
  ads = 0;
  $("#ads").classList.remove("active");
  video.style.transform = "";
  for (const d of drones) {
    scene.add(d.g);
    d.g.scale.setScalar(1);
  }
  mode = "";
  video.hidden = true;
  menu.style.display = "flex";
  hud.style.display = "none";
  document.body.style.cursor = "";
  $("#info").textContent =
    title +
    " • " +
    hits +
    "/15 hits • " +
    Math.round((100 * hits) / Math.max(1, shots)) +
    "% accuracy";
}
function load() {
  if (!reload && rounds < 12) {
    reload = performance.now() + 1200;
    effect(audio, "reload");
  }
}
onkeydown = (e) => {
  if (mode) {
    if (e.key === "Escape") finish("Session ended");
    if (e.key.toLowerCase() === "r") load();
  }
};
onpointermove = (e) => {
  if (e.pointerType === "mouse" && !e.target.closest?.("button"))
    move(e.clientX, e.clientY);
};
$("#quit").onclick = () => finish("Session ended");
$("#refill").onclick = load;
const ray = new T.Raycaster(),
  sample = document.createElement("canvas");
sample.width = sample.height = 24;
const ctx = sample.getContext("2d", { willReadFrequently: true });
function marker() {
  if (!video.videoWidth) return false;
  let scale =
    (Math.tan((29 * Math.PI) / 180) / Math.tan((camera.fov * Math.PI) / 360)) *
    Math.max(innerWidth / video.videoWidth, innerHeight / video.videoHeight);
  ctx.clearRect(0, 0, 24, 24);
  ctx.drawImage(
    video,
    video.videoWidth / 2 + (x - innerWidth / 2 - 12) / scale,
    video.videoHeight / 2 + (y - innerHeight / 2 - 12) / scale,
    24 / scale,
    24 / scale,
    0,
    0,
    24,
    24,
  );
  let a = ctx.getImageData(0, 0, 24, 24).data,
    n = 0;
  for (let i = 0; i < a.length; i += 4)
    if (
      a[i] > 110 &&
      a[i + 2] > 85 &&
      a[i] > a[i + 1] * 1.45 &&
      a[i + 2] > a[i + 1] * 1.35
    )
      n++;
  return n > 180;
}
onpointerdown = (e) => {
  if (!mode || waiting || e.button !== 0 || reload) return;
  if (e.target.closest?.("button") && e.target.id !== "fire") return;
  if (e.target.id !== "fire" && (mode !== "tag" || e.pointerType === "mouse"))
    move(e.clientX, e.clientY);
  else if (e.pointerType !== "mouse") move(innerWidth / 2, innerHeight / 2);
  let now = performance.now();
  if (now - lastShot < 165) return;
  lastShot = now;
  shots++;
  rounds--;
  effect(audio, "shot");
  navigator.vibrate?.(22);
  aim.animate([{ scale: "1.35" }, { scale: "1" }], 150);
  let hit = false;
  if (mode === "tag") {
    if (!locked && marker()) {
      hit = true;
      locked = true;
    }
  } else {
    ray.setFromCamera(
      new T.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2),
      camera,
    );
    let obj = ray.intersectObjects(
      drones.filter((d) => d.g.visible).map((d) => d.g),
      true,
    )[0]?.object;
    let d = drones.find((d) => d.g === obj?.parent);
    if (d) {
      hit = true;
      d.g.visible = false;
      d.back = now + (mode === "solo" && hits >= 10 ? 280 : 1150);
      if (mode !== "solo" || hits < 10) d.fire = now + 6500;
      for (let i = 0; i < 22; i++) {
        let p = box(
          mode === "solo" ? ar : scene,
          0,
          0,
          0,
          0.055,
          0.055,
          0.23,
          i % 2 ? orange : 0xffef91,
          true,
        );
        p.position.copy(d.g.position);
        parts.push({
          p,
          v: new T.Vector3(
            Math.random() - 0.5,
            Math.random() - 0.35,
            Math.random() - 0.5,
          ).multiplyScalar(10),
          until: now + 550,
        });
      }
    }
  }
  if (hit) {
    if (socket) socket.send("tag");
    else hits++;
    effect(audio, "hit");
    hud.animate(
      [{ background: "#60ffbf33" }, { background: "transparent" }],
      200,
    );
  }
  if (hits >= 15) finish("Mission complete");
  else if (!rounds) load();
};
let prev = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let t = now / 1000,
    dt = Math.min(0.05, (now - prev) / 1000);
  prev = now;
  ads = T.MathUtils.damp(ads, zoom ? 1 : 0, 16, dt);
  camera.fov = 58 - 18 * ads;
  camera.updateProjectionMatrix();
  if (!video.hidden)
    video.style.transform =
      "scale(" +
      Math.tan((29 * Math.PI) / 180) / Math.tan((camera.fov * Math.PI) / 360) +
      ")";

  if (mode === "tag") {
    renderer.setClearColor(0, 0);
    renderer.clear();
    let found = marker();
    if (!found) locked = false;
    aim.style.borderColor = found ? "#61ff99" : "white";
    $("#hint").textContent = waiting
      ? "Waiting for second player…"
      : locked
        ? "Move off the card to rearm"
        : found
          ? "TARGET LOCKED"
          : "Aim at a bright magenta card";
  } else {
    aim.style.borderColor = "white";
    $("#hint").textContent = "";
    camera.position.x = mode ? 0 : -3;
    const solo = mode === "solo",
      boss = solo && hits >= 10;
    if (solo)
      $("#hint").textContent =
        (boss
          ? "BOSS  •  " + (15 - hits) + " HP"
          : "WAVE 0" + (hits < 5 ? 1 : 2)) +
        "  /  " +
        (origin ? "TURN TO AIM" : "TAP TO SHOOT");
    for (let d of drones) {
      let { g, i } = d;
      g.visible = !mode || now >= d.back;
      if (solo && i >= (boss ? 1 : hits < 5 ? 2 : 4)) {
        g.visible = false;
        d.fire = now + 4000;
        continue;
      }
      g.scale.setScalar(boss ? 1.65 : 1);
      let z = mode ? 10 + i * 3 : 9 + i * 4;
      let a = mode ? Math.min(camera.aspect, 1.7) : 1.5;
      g.position.set(
        mode
          ? z *
              a *
              ((i % 2 ? 1 : -1) * 0.215 + 0.12 * Math.sin(t * 1.4 + i * 2))
          : i === 0
            ? 1.2
            : 3 + i * 1.7,
        (i < 2 ? 0.9 : -1.4) + 0.66 * Math.sin(t * 1.9 + i * 4),
        -z,
      );
      if (boss)
        g.position.set(a * 1.4 * Math.sin(t * 1.8), Math.cos(t * 2), -12);
      g.rotation.z = 0.14 * Math.cos(t * 1.4 + i * 2);
      g.rotation.y = 0.23 * Math.sin(t + i);
      d.rotors.forEach((r) => (r.rotation.y = t * 43));
      d.core.material.color.set(
        mode && d.fire - now < 1200 ? 0xffff55 : 0xff4211,
      );
      if (mode && now > d.fire) {
        health -= boss ? 25 : 10;
        d.fire = now + (boss ? 2300 : 6400);
        effect(audio, "damage");
        hud.animate(
          [{ background: "#ff200066" }, { background: "transparent" }],
          320,
        );
      }
    }
    for (let j = parts.length - 1; j >= 0; j--) {
      let { p, v, until } = parts[j];
      p.position.addScaledVector(v, dt);
      v.y -= 15 * dt;
      if (now > until) {
        p.removeFromParent();
        p.geometry.dispose();
        p.material.dispose();
        parts.splice(j, 1);
      }
    }
    renderer.render(solo ? ar : scene, camera);
  }
  if (mode) {
    weapon.draw(
      renderer,
      now,
      camera.aspect,
      Math.max(0, 1 - (now - lastShot) / 195),
      reload ? Math.min(1, 1 - (reload - now) / 1200) : 0,
      ads,
    );
    if (reload && now >= reload) {
      reload = 0;
      rounds = 12;
    }
    $("#score").textContent = "HITS  " + hits + " / 15";
    $("#time").textContent =
      Math.max(0, Math.ceil((end - now) / 1000)) + " SEC";
    $("#hp").textContent =
      mode !== "tag"
        ? "ARMOR  " + health
        : socket
          ? "RIVAL " + opponent
          : "CAMERA • LOCAL";
    $("#ammo").textContent = reload ? "RELOADING" : rounds + " / 12";
    if (!socket && (health <= 0 || now >= end))
      finish(health <= 0 ? "Armor depleted" : "Time up");
  }
}
requestAnimationFrame(frame);
