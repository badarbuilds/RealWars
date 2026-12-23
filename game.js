import { nearby } from "./nearby.js";
import { initCarousel } from "./carousel.js";
import { nativeRoom } from "./native-room.js";
import { flight, direction } from "./flight.js";
import { createWeapon } from "./weapon.js";
import { detect, stopDetector, teamStatus } from "./players.js";
import { guns } from "./arsenal.js";
import { openRoom } from "./room.js";
import { effect, preload } from "./audio.js";
let weapon = createWeapon(),
  index = 0,
  preview = false,
  autoFire = null,
  room = null,
  roomStarting = false,
  team = "",
  lobby = "",
  lastTag = -1000,
  personal = 0;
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
let nativeSample = false,
  orientationStart = 0;
const spin = new T.Quaternion(),
  axisZ = new T.Vector3(0, 0, 1);
function readAttitude() {
  const value = window.Attitude?.read();
  if (!value) return;
  const q = value.split(",").map(Number);
  if (q.length !== 5 || !q.every(Number.isFinite)) return;
  if (!nativeSample) {
    nativeSample = true;
    origin = null;
  }
  orientation
    .set(...q.slice(0, 4))
    .normalize()
    .multiply(spin.setFromAxisAngle(axisZ, (-q[4] * Math.PI) / 2));
  origin ??= orientation.clone().invert();
  camera.quaternion.copy(origin).multiply(orientation);
}
const orientation = new T.Quaternion();
function motion(e) {
  if (nativeSample || room) return;
  if (
    (mode !== "solo" && mode !== "range") ||
    e.alpha == null ||
    e.beta == null ||
    e.gamma == null
  )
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
import { createDrone } from "./drone.js";
for (let i = 0; i < 5; i++) {
  const d = createDrone(i);
  scene.add(d.g);
  drones.push(d);
}
const goals = [3, 7, 12, 16, 21, 28];
const target = () => (mode === "solo" ? 28 : 15);
let paused = 0,
  pulses = 2,
  jam = 0,
  offset = 0;
function togglePause() {
  if (!mode || socket || (room && !room.placed)) return;
  if (!paused) {
    paused = performance.now();
    autoFire = null;
  } else {
    const delay = performance.now() - paused;
    offset += delay;
    end += delay;
    lastShot += delay;
    if (reload) reload += delay;
    if (jam) jam += delay;
    drones.forEach((d) => {
      d.fire += delay;
      d.back += delay;
    });
    parts.forEach((p) => (p.until += delay));
    paused = 0;
  }
  $("#break").hidden = !paused;
}
$("#pause").onclick = $("#resume").onclick = togglePause;
$("#leave").onclick = () => finish("Session ended");
$("#pulse").onclick = () => {
  if (paused || !pulses || performance.now() < jam || (room && !room.placed))
    return;
  pulses--;
  jam = performance.now() + 4000;
  drones.forEach((d) => (d.fire += 4000));
  effect(audio, "hit");
  hud.animate(
    [{ background: "#67faff88" }, { background: "transparent" }],
    420,
  );
};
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
const apk = location.hostname === "appassets.androidplatform.net";
const lan = !!window.Lan;
let hosting = false,
  codeText = "";
const discovery = nearby({
  host: () => openCamera({ host: true }),
  join: (code) => openCamera({ host: false, code }),
  available: () =>
    !mode && !pending && !roomStarting && !preview && $("#results").hidden,
});
$("#server").hidden = lan;
$("#host").onclick = () => {
  if (lan) {
    openCamera({ host: true });
    return;
  }
  $("#code").value = crypto
    .getRandomValues(new Uint32Array(1))[0]
    .toString(36)
    .padStart(7, "0")
    .toUpperCase();
  $("#duel").click();
};
$("#cancelMatch").onclick = () => finish("Session ended");
$("#startMatch").onclick = () => window.Lan?.start();
$("#again").onclick = () => {
  $("#results").hidden = true;
  discovery.start();
  $("#lobby").open = false;
  menu.style.display = "flex";
};
function showLobby(m) {
  discovery.lobby(m, hosting);
  codeText = m.code || codeText;
  $("#matchPanel").hidden = false;
  hud.style.display = "none";
  document.body.style.cursor = "";
  $("#roomCode").textContent = codeText;
  $("#matchStatus").textContent =
    team +
    " · " +
    m.count +
    "/" +
    m.size +
    " ready" +
    (m.size === 6
      ? " · Wear " + (team === "BLUE" ? "blue" : "yellow or orange") + " on top"
      : "");
  $("#roster").replaceChildren(
    ...Array.from({ length: m.size }, (_, i) => {
      const slot = document.createElement("span");
      slot.className =
        i >= m.count ? "empty" : m.size === 6 && i % 2 ? "amber" : "blue";
      slot.textContent =
        i >= m.count ? "OPEN" : i === m.id ? "YOU" : "P" + (i + 1);
      return slot;
    }),
  );
  $("#startMatch").hidden = !hosting;
  $("#startMatch").disabled = m.count !== m.size;
}
$("#server").value = apk ? "" : location.host;
$("#join").onclick = () => {
  $("#info").classList.remove("notice");
  $("#lobby").open = true;
  $("#lobby").scrollIntoView({ block: "nearest" });
};
guns.forEach((g, i) => $("#gun").add(new Option(g.name, i)));
initCarousel(guns);
function equip() {
  index = Number($("#gun").value);
  weapon.dispose();
  weapon = createWeapon(index, {
    sight: $("#sight").checked,
    muzzle: $("#muzzle").checked,
    stock: $("#stock").checked,
  });
  $("#spec").textContent =
    guns[index].category +
    " · " +
    guns[index].capacity +
    " RDS · " +
    (guns[index].auto ? "AUTO" : "SEMI");
  $("#loadout").textContent = "ARMORY / " + guns[index].name;
}
for (const id of ["gun", "sight", "muzzle", "stock"])
  $("#" + id).onchange = equip;
$("#loadout").onclick = () => {
  if (pending || roomStarting) return;
  preview = true;
  menu.style.display = "none";
  $("#armory").style.display = "flex";
  equip();
};
$("#equip").onclick = () => {
  preview = false;
  menu.style.display = "flex";
  $("#armory").style.display = "none";
};
function clockStart() {
  if (room) room.epoch = performance.now();
  end = performance.now() + (mode === "solo" ? 110000 : 60000);
  drones.forEach((d, i) => {
    d.back = 0;
    d.fire = performance.now() + 5000 + i * 1300;
  });
}
const permissionMessage =
  "Camera blocked. Open Android Settings → Apps → RealWars → Permissions → Camera and allow access.";
function askCamera() {
  if (!window.GameCamera) return Promise.resolve(true);
  return new Promise((resolve) => {
    window.cameraReply = resolve;
    window.GameCamera.ask();
  });
}
function currentView() {
  return room?.native
    ? room.camera
    : room
      ? room.renderer.xr.getCamera().cameras[0]
      : camera;
}
window.spatialClosed = () => {
  if (room?.native) finish("Room closed");
};
window.spatialError = () => {
  if (!room?.native) return;
  finish("ARCore unavailable. Starting live camera with rotation tracking.");
  openCamera(null, true);
};
if (apk) {
  $("#room").onclick = async () => {
    if (mode || pending || roomStarting || preview) return;
    pending = true;
    try {
      audio ??= new AudioContext();
      audio.resume();
      preload(audio);
      if (!(await askCamera())) {
        $("#info").classList.add("notice");
        $("#info").textContent = permissionMessage;
        return;
      }
      room = nativeRoom(ar, clockStart);
      document.body.classList.add("spatial");
      $("#ads").hidden = true;
      start("solo");
      $("#hint").textContent = "Opening rear camera…";
      window.GameCamera.begin();
    } finally {
      pending = false;
    }
  };
} else
  $("#room").onclick = async (e) => {
    e.preventDefault();
    if (pending || roomStarting) return;
    roomStarting = true;
    audio ??= new AudioContext();
    audio.resume();
    preload(audio);
    try {
      room = await openRoom({
        hud,
        scene: ar,
        ready: clockStart,
        ended() {
          room = null;
          document.body.prepend(renderer.domElement);
          $("#ads").hidden = false;
          if (mode === "solo") finish("Room closed");
        },
        render(time, r, canPlace) {
          if (!room || !mode) return;
          if (r.lost) {
            $("#hint").textContent = "TRACKING LOST · Scan the floor again";
            if (r.placed && !paused) togglePause();
            return;
          }
          if (!r.placed) {
            drones.forEach((d) => (d.g.visible = false));
            $("#hint").textContent = canPlace
              ? "Press FIRE to place drones here"
              : "Scan the floor 1–8 m away";
            $("#score").textContent = "ROOM SCAN";
            for (const el of ["time", "hp", "ammo"])
              $("#" + el).textContent = "";
            renderer.setClearColor(0, 0);
            renderer.clear();
            return;
          }
          frame(time, true);
        },
      });
      hud.prepend(renderer.domElement);
      $("#ads").hidden = true;
      start("solo");
    } catch (err) {
      $("#info").textContent =
        "Room AR needs ARCore and compatible Chrome. " + err.message;
    } finally {
      roomStarting = false;
    }
  };
if (location.search.includes("roomar=1"))
  $("#info").textContent =
    "Tap ROOM AR, scan the floor at the far corner, then press FIRE to place the wave.";
function start(kind, match = false) {
  if (!match) discovery.stop();
  audio ??= new AudioContext();
  audio.resume();
  preload(audio);
  effect(audio, "ready");
  team = "";
  lastTag = -1000;
  mode = kind;
  renderer.setClearColor(0, 0);
  offset = paused = jam = 0;
  pulses = 2;
  $("#break").hidden = true;
  $("#pulse").hidden = $("#vitality").hidden = mode === "tag";
  $("#pause").hidden = false;
  $("#pulse").disabled = false;
  $("#pulse").textContent = "EMP ×2";
  if (!room && kind !== "tag") {
    nativeSample = false;
    orientationStart = performance.now();
    window.Attitude?.enable(true);
    window.addEventListener("deviceorientation", motion);
  }
  for (const d of drones) (kind !== "tag" ? ar : scene).add(d.g);
  move(innerWidth / 2, innerHeight / 2);
  lastShot = -1000;
  opponent = 0;
  hits = shots = reload = personal = 0;
  rounds = guns[index].capacity;
  health = 100;
  end = performance.now() + (mode === "solo" ? 110000 : 60000);
  drones.forEach((d) => {
    d.back = 0;
    d.fire = performance.now() + 5000 + d.i * 1300;
  });
  menu.style.display = "none";
  hud.style.display = "block";
  document.body.style.cursor = "none";
  video.hidden = !!room;
}
$("#range").onclick = () => {
  openCamera(null, false, true);
};
$("#cam").onclick = () => openCamera();
$("#duel").onclick = () => {
  const code = $("#code").value.trim().toUpperCase(),
    host = $("#server").value.trim();
  if (lan) {
    const clean = code.replace(/[ -]/g, "");
    if (!/^[A-Z0-9]{12}$/.test(clean)) {
      $("#code").setCustomValidity("Enter the 12 character room code");
      $("#code").reportValidity();
      $("#code").oninput = () => $("#code").setCustomValidity("");
      return;
    }
    openCamera({ host: false, code: clean });
    return;
  }
  if (
    !/^[A-Z0-9]{4,10}$/.test(code) ||
    !/^[-a-z0-9.]+(:[0-9]{1,5})?$/i.test(host)
  ) {
    $("#info").textContent =
      "Enter a room code and a server hostname with optional port.";
    return;
  }
  try {
    openCamera(
      new URL(
        (location.protocol === "https:" ? "wss://" : "ws://") +
          host +
          "/match?room=" +
          code +
          "&size=" +
          $("#size").value,
      ).href,
    );
  } catch {
    $("#info").textContent = "Invalid server.";
  }
};
function connect(url) {
  $("#pause").hidden = true;
  waiting = true;
  lobby = "Connecting…";
  hosting = typeof url === "object" && url.host;
  codeText = typeof url === "object" ? url.code || "" : $("#code").value;
  if (typeof url === "object") {
    const peer = (socket = {
      send: () => window.Lan.tag(),
      close: () => window.Lan.leave(),
    });
    window.onLanEvent = (m) => {
      if (socket === peer) handleMatch(m);
    };
    if (hosting) window.Lan.host(Number($("#size").value));
    else window.Lan.join(url.code);
    return;
  }
  const peer = (socket = new WebSocket(url));
  peer.onclose = (e) => {
    if (socket === peer)
      finish(e.reason || "Room unavailable. Check the server.");
  };
  peer.onmessage = (e) => {
    if (socket !== peer) return;
    handleMatch(JSON.parse(e.data));
  };
}
function handleMatch(m) {
  if (m.type === "error") {
    finish(m.reason || "Connection failed");
    return;
  }
  team = m.size === 6 ? (m.team ? "AMBER" : "BLUE") : "P" + (m.team + 1);
  if (m.type === "wait") {
    showLobby(m);
    lobby = team + " · " + m.count + "/" + m.size + " joined";
    return;
  }
  if (m.type === "start") {
    discovery.stop();
    $("#matchPanel").hidden = true;
    hud.style.display = "block";
    document.body.style.cursor = "none";
    effect(audio, "ready");
    autoFire = null;
    waiting = false;
    end = performance.now() + (mode === "solo" ? 110000 : 60000);
  }
  if (m.them > opponent) {
    effect(audio, "damage");
    hud.animate([{ background: "#f303" }, { background: "transparent" }], 350);
  }
  hits = m.me;
  opponent = m.them;
  if (m.type === "end")
    finish(hits === opponent ? "Draw" : hits > opponent ? "Victory" : "Defeat");
  if (m.type === "left" || m.type === "timeout")
    finish(m.type === "left" ? "Opponent left" : "Room timed out");
}
async function openCamera(code, solo = false, drills = false) {
  if (pending || roomStarting) return;
  pending = true;
  audio ??= new AudioContext();
  audio.resume();
  $("#range").disabled = true;
  try {
    if (!(await askCamera())) {
      $("#info").classList.add("notice");
      $("#info").textContent = permissionMessage;
      return;
    }
    if ((solo || drills) && window.DeviceOrientationEvent?.requestPermission)
      await DeviceOrientationEvent.requestPermission().catch(() => {});
    video.srcObject = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" } },
      audio: false,
    });
    await video.play();
    start(drills ? "range" : solo ? "solo" : "tag", !!code);
    if (code) connect(code);
  } catch (err) {
    if (mode) finish("Cannot connect");
    else stopVideo();
    $("#info").textContent =
      err.name === "NotAllowedError" && apk
        ? permissionMessage
        : "Camera unavailable. Close other camera apps and check permissions.";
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
  $("#info").classList.add("notice");
  $("#matchPanel").hidden = true;
  const showResults = [
    "Victory",
    "Defeat",
    "Draw",
    "Mission complete",
    "Armor depleted",
    "Time up",
  ].includes(title);
  const result = title;
  const score = socket ? hits + " – " + opponent : hits + " / " + target();
  const goal = target();
  paused = 0;
  $("#break").hidden = true;
  autoFire = null;
  stopDetector();
  if (room) {
    const current = room;
    room = null;
    if (current.native) {
      current.close();
      $("#ads").hidden = false;
    } else current.session.end();
  }

  if (socket) {
    if (showResults) title += " " + hits + "–" + opponent;
    socket.close();
    socket = null;
  }
  waiting = false;
  if (title.startsWith("Victory") || title === "Mission complete")
    effect(audio, "win");
  stopVideo();
  window.Attitude?.enable(false);
  nativeSample = false;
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
  discovery.reset();
  video.hidden = true;
  menu.style.display = "flex";
  hud.style.display = "none";
  document.body.style.cursor = "";
  $("#info").textContent =
    title +
    " • " +
    hits +
    "/" +
    goal +
    " hits • " +
    Math.round((100 * personal) / Math.max(1, shots)) +
    "% accuracy";
  if (showResults) {
    discovery.stop();
    menu.style.display = "none";
    $("#results").hidden = false;
    $("#results").dataset.outcome = [
      "Defeat",
      "Armor depleted",
      "Time up",
    ].includes(result)
      ? "loss"
      : "win";
    $("#resultTitle").textContent = result;
    $("#resultStats").textContent =
      score +
      "  •  " +
      personal +
      " hits  •  " +
      Math.round((100 * personal) / Math.max(1, shots)) +
      "% accuracy";
  }
}
function load() {
  if (!paused && !reload && rounds < guns[index].capacity) {
    reload = performance.now() + 1200;
    effect(audio, "reload");
  }
}
onkeydown = (e) => {
  if (mode) {
    if (e.key.toLowerCase() === "p") togglePause();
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
const ray = new T.Raycaster();
function player() {
  return detect(
    video,
    x,
    y,
    Math.tan((29 * Math.PI) / 180) / Math.tan((camera.fov * Math.PI) / 360),
    (err) => finish("Detector: " + err),
    team,
  );
}
onpointercancel =
  onpointerup =
  onblur =
    () => {
      autoFire = null;
    };
onpointerdown = (e) => {
  if (room?.lost) return;
  if (room && !room.placed) {
    if (e.target.id === "fire") room.place();
    return;
  }
  if (waiting) return;
  if (e.target.id === "fire" && guns[index].auto) autoFire = e;
  shoot(e);
};
function shoot(e) {
  if (paused || !mode || waiting || e.button !== 0 || reload) return;
  if (e.target.closest?.("button") && e.target.id !== "fire") return;
  if (e.target.id !== "fire" && (mode !== "tag" || e.pointerType === "mouse"))
    move(e.clientX, e.clientY);
  else if (e.pointerType !== "mouse") move(innerWidth / 2, innerHeight / 2);
  let now = performance.now();
  if (now - lastShot < guns[index].interval) return;
  lastShot = now;
  shots++;
  rounds--;
  effect(audio, "shot", index);
  navigator.vibrate?.(22);
  aim.animate([{ scale: "1.35" }, { scale: "1" }], 150);
  let hit = false;
  if (mode === "tag") {
    if (now - lastTag >= 750 && player()) {
      hit = true;
      lastTag = now;
    }
  } else {
    if (room && (!room.placed || !currentView())) return;
    if (room) {
      move(innerWidth / 2, innerHeight / 2);
      ray.setFromCamera(new T.Vector2(), currentView());
    } else
      ray.setFromCamera(
        new T.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2),
        camera,
      );
    let obj = ray.intersectObjects(
      drones.filter((d) => d.g.visible).map((d) => d.g),
      true,
    )[0]?.object;
    while (obj && obj.parent !== scene && obj.parent !== ar) obj = obj.parent;
    let d = drones.find((d) => d.g === obj);
    if (d) {
      hit = true;
      d.g.visible = false;
      d.back = now + (d.i === 4 ? 280 : 1150);
      if (d.i !== 4) d.fire = now + 6500;
      for (let i = 0; i < 22; i++) {
        let p = box(
          mode !== "tag" ? ar : scene,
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
        if (room) p.scale.setScalar(0.12);
        parts.push({
          p,
          v: new T.Vector3(
            Math.random() - 0.5,
            Math.random() - 0.35,
            Math.random() - 0.5,
          ).multiplyScalar(room ? 1.6 : 10),
          until: now + 550,
        });
      }
    }
  }
  if (!hit && room?.native) window.Spatial.mark();
  if (hit) {
    personal++;
    if (socket) socket.send("tag");
    else hits++;
    effect(audio, "hit");
    hud.animate(
      [{ background: "#60ffbf33" }, { background: "transparent" }],
      200,
    );
  }
  if (!socket && hits >= target()) finish("Mission complete");
  else if (!rounds) load();
}
let prev = 0;
function frame(now, xr = false) {
  if (!xr) {
    requestAnimationFrame(frame);
    if (room?.native) {
      const message = room.update();
      if (message === "timeout") {
        window.spatialError();
        return;
      }
      if (message) {
        autoFire = null;
        drones.forEach((d) => (d.g.visible = false));
        $("#hint").textContent = message;
        $("#score").textContent = "ROOM SCAN";
        for (const id of ["time", "ammo", "hp"]) $("#" + id).textContent = "";
        renderer.setClearColor(0, 0);
        renderer.render(ar, room.camera);
        return;
      }
    } else if (room) return;
  }
  if (preview) {
    renderer.setClearColor(0x26333d);
    renderer.clear();
    weapon.preview(renderer, now, camera.aspect);
    return;
  }
  if (paused) return;
  if (mode && mode !== "tag" && !room) readAttitude();
  if (autoFire) shoot(autoFire);
  if (room && xr && !mode) return;

  let t = (now - offset) / 1000,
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
    const found = player();
    const status = teamStatus();
    aim.style.borderColor = found ? "#61ff99" : "white";
    $("#hint").textContent = waiting
      ? lobby
      : found === null
        ? "Loading local pose model…"
        : now - lastTag < 750
          ? "TAGGED"
          : status === "friendly"
            ? "ALLY · BLOCKED"
            : status === "unknown"
              ? "SHOW TEAM COLOR"
              : found
                ? "PLAYER IN SIGHT"
                : "Center a consenting player";
  } else {
    aim.style.borderColor = "white";
    $("#hint").textContent = "";
    camera.position.x = mode ? 0 : -3;
    const solo = mode === "solo",
      wave = solo ? goals.findIndex((n) => n > hits) + 1 : 0,
      boss = solo && (wave === 3 || wave === 6);
    if (solo)
      $("#hint").textContent =
        "WAVE " +
        wave +
        " / 6" +
        (boss ? " · BOSS " + (goals[wave - 1] - hits) + " HP" : "");
    if (solo && !room && !origin && now - orientationStart > 2500) {
      finish("Motion unavailable. Choose Camera Drills.");
      return;
    }
    if (mode === "range")
      $("#hint").textContent = origin
        ? "TURN TO AIM"
        : "TAP DRILL · NO TRACKING";
    if (mode) {
      $("#pulse").disabled = now < jam || pulses === 0;
      $("#pulse").textContent =
        now < jam
          ? "EMP " + Math.ceil((jam - now) / 1000) + "s"
          : "EMP ×" + pulses;
    }
    for (let d of drones) {
      let { g, i } = d;
      g.visible = !mode || now >= d.back;
      if (
        boss
          ? i !== 4
          : i === 4 || (solo && i >= (wave === 1 ? 2 : wave === 2 ? 3 : 4))
      ) {
        g.visible = false;
        d.fire = now + 4000;
        continue;
      }
      g.scale.setScalar(boss ? (wave === 6 ? 1.48 : 1.3) : 1);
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
      if (room) {
        g.scale.multiplyScalar(0.12);
        flight(g.position, room, i, (now - offset - room.epoch) / 1000);
        room.ground(i, g);
      }
      g.rotation.z = 0.14 * Math.cos(t * 1.4 + i * 2);
      g.rotation.y =
        (room ? 2 * Math.atan2(room.rotation.y, room.rotation.w) : 0) +
        0.23 * Math.sin(t + i);
      d.rotors.forEach((r) => (r.rotation.y = t * 43));
      d.core.material.color.set(
        mode && now < jam
          ? 0x36eaff
          : mode && d.fire - now < 1200
            ? 0xffff55
            : 0xff4211,
      );
      if (mode && now >= jam && g.visible && now > d.fire) {
        health -= boss ? 25 : 10;
        d.fire = now + (boss ? 2300 : 6400 - wave * 400);
        effect(audio, "damage");
        hud.animate(
          [{ background: "#ff200066" }, { background: "transparent" }],
          320,
        );
      }
    }
    if (solo || mode === "range") {
      const view = currentView();
      if (!room) view.updateMatrixWorld();
      const alive = drones.filter((d) => d.g.visible);
      if (view && alive.length) {
        const cues = alive.map((d) => direction(view, d.g.position));
        if (cues.every(Boolean)) $("#hint").textContent += " · " + cues[0];
      }
    }
    for (let j = parts.length - 1; j >= 0; j--) {
      let { p, v, until } = parts[j];
      p.position.addScaledVector(v, dt);
      v.y -= (room ? 3 : 15) * dt;
      if (now > until) {
        p.removeFromParent();
        p.geometry.dispose();
        p.material.dispose();
        parts.splice(j, 1);
      }
    }
    if (room?.native) {
      renderer.setClearColor(0, 0);
      renderer.render(ar, room.camera);
    } else if (room) {
      renderer.setClearColor(0, 0);
      renderer.clear();
    } else renderer.render(mode ? ar : scene, camera);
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
      rounds = guns[index].capacity;
    }
    $("#score").textContent = (team || "HITS") + "  " + hits + " / " + target();
    $("#time").textContent = waiting
      ? "LOBBY"
      : Math.max(0, Math.ceil((end - now) / 1000)) + " SEC";
    $("#hp").textContent =
      mode !== "tag"
        ? "ARMOR  " + health
        : socket
          ? "RIVAL " + opponent
          : "CAMERA • LOCAL";
    $("#vitality i").style.height = Math.max(0, health) + "%";
    $("#mag i").style.height = (100 * rounds) / guns[index].capacity + "%";
    $("#ammo").textContent = reload
      ? "RELOADING"
      : guns[index].name + "  " + rounds + " / " + guns[index].capacity;
    if (!socket && (health <= 0 || now >= end))
      finish(health <= 0 ? "Armor depleted" : "Time up");
  }
}
requestAnimationFrame(frame);
