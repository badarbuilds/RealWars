// Invitations are temporary, and the connection code stays inside the native
// bridge until the invited player explicitly accepts.
export function nearby({ host, join, available }) {
  const bridge = window.Nearby;
  if (!bridge) return { stop() {}, start() {}, lobby() {}, reset() {} };
  const $ = (s) => document.querySelector(s);
  const panel = document.createElement("aside");
  panel.id = "nearby";
  panel.innerHTML =
    '<div class="eyebrow">Nearby players</div><p id="nearNote" role="status"></p><div id="peers"></div>';
  const prompt = document.createElement("div");
  prompt.className = "layer";
  prompt.id = "invitePrompt";
  prompt.hidden = true;
  prompt.innerHTML =
    '<div class="dialog"><div class="eyebrow">Match invite</div><h2></h2><p>Join this player on your local network? Camera access is needed to play.</p><div class="actions"><button id="decline">DECLINE</button><button class="primary" id="accept">ACCEPT</button></div></div>';
  document.body.append(prompt);
  $("#matchSetup").append(panel);
  document.body.classList.add("has-nearby");
  $("#nickname").hidden = false;
  const nickname = $("#myName");
  nickname.value = localStorage.getItem("displayName") || "";
  nickname.onchange = () => {
    localStorage.setItem("displayName", nickname.value.trim());
    stop();
    start();
  };
  let active = false,
    peers = [],
    code = "",
    first = "",
    full = false,
    accepting = "",
    error = "";
  const invites = new Map(),
    states = new Map();
  function draw() {
    $("#nearNote").textContent =
      error ||
      (full
        ? "Room full"
        : peers.length
          ? "Tap Invite to play on this Wi-Fi."
          : "Searching… Open RealWars on the same Wi-Fi.");
    const nodes = peers.map((p) => {
      const row = document.createElement("button");
      const name = document.createElement("span"),
        label = document.createElement("b");
      const state = states.get(p.id);
      name.textContent = p.name + " · " + p.id.slice(-4).toUpperCase();
      label.textContent = state || "INVITE +";
      row.disabled = full || state === "SENT" || !!first;
      row.append(name, label);
      row.onclick = () => {
        if (code) send(p.id);
        else if (available()) {
          first = p.id;
          draw();
          host().finally(() => {
            if (available()) first = "";
            draw();
          });
        }
      };
      return row;
    });
    $("#peers").replaceChildren(...nodes);
  }
  function send(id) {
    states.set(id, "SENT");
    draw();
    bridge.invite(id, code);
  }
  function show() {
    const next = invites.values().next().value;
    prompt.hidden = !next || !available() || !!accepting;
    if (next)
      prompt.querySelector("h2").textContent = next.name + " invited you";
  }
  $("#accept").onclick = () => {
    const id = invites.keys().next().value;
    if (!id || !available()) return;
    accepting = id;
    prompt.hidden = true;
    bridge.accept(id);
  };
  $("#decline").onclick = () => {
    const id = invites.keys().next().value;
    if (id) {
      invites.delete(id);
      bridge.decline(id);
    }
    show();
  };
  function start() {
    if (active || document.hidden) return;
    active = true;
    error = "";
    bridge.start(nickname.value.trim());
    draw();
  }
  function stop() {
    if (active) bridge.stop();
    active = false;
    states.clear();
    invites.clear();
    peers = [];
    code = first = accepting = "";
    full = false;
    prompt.hidden = true;
  }
  function reset() {
    stop();
    $("#matchSetup").append(panel);
    panel.hidden = false;
    start();
  }
  window.onNearbyEvent = (e) => {
    if (!active) return;
    switch (e.type) {
      case "peers":
        peers = e.peers;
        break;
      case "invite":
        if (!available()) {
          bridge.decline(e.id);
          return;
        }
        invites.set(e.id, e);
        show();
        return;
      case "accepted":
        if (accepting === e.id && available()) {
          accepting = "";
          invites.clear();
          prompt.hidden = true;
          join(e.code);
        }
        return;
      case "declined":
      case "expired":
        if (accepting === e.id) accepting = "";
        if (invites.delete(e.id)) {
          show();
          return;
        }
        states.set(e.id, "RETRY");
        break;
      case "error":
        error = e.reason;
        accepting = "";
        states.clear();
        show();
        break;
    }
    draw();
  };
  function lobby(m, isHost) {
    prompt.hidden = true;
    invites.clear();
    if (!isHost) {
      stop();
      return;
    }
    code = m.code;
    full = m.count >= m.size;
    $("#matchPanel .dialog").append(panel);
    panel.hidden = full;
    if (first) {
      const id = first;
      first = "";
      send(id);
    }
    draw();
  }
  // Native lifecycle suspends the socket while backgrounded. Do not reset
  // the selected peer when Android shows a camera permission dialog.
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && available()) start();
  });
  start();
  return { start, stop, lobby, reset };
}
