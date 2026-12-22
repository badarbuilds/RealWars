const fs = require("node:fs"),
  { WebSocketServer } = require("ws");
const serve = (req, res) => {
  const file = {
    "/": "index.html",
    "/index.html": "index.html",
    "/bundle.js": "bundle.js",
  }[req.url];
  if (
    /^\/[a-zA-Z0-9.-]+\.(wasm|bin|json|js)$/.test(req.url) &&
    fs.existsSync(__dirname + "/public" + req.url)
  ) {
    const ext = req.url.split(".").pop();
    res.setHeader(
      "Content-Type",
      {
        js: "application/javascript",
        wasm: "application/wasm",
        json: "application/json",
      }[ext] || "application/octet-stream",
    );
    fs.createReadStream(__dirname + "/public" + req.url).pipe(res);
    return;
  }
  if (!file) {
    res.writeHead(404).end();
    return;
  }
  res.setHeader(
    "Content-Type",
    file.endsWith("js") ? "application/javascript" : "text/html; charset=utf-8",
  );
  res.end(fs.readFileSync(__dirname + "/" + file));
};
const secure = process.env.TLS_CERT && process.env.TLS_KEY;
const server = secure
  ? require("node:https").createServer(
      {
        cert: fs.readFileSync(process.env.TLS_CERT),
        key: fs.readFileSync(process.env.TLS_KEY),
      },
      serve,
    )
  : require("node:http").createServer(serve);
const rooms = new Map();
new WebSocketServer({
  server,
  path: "/match",
  maxPayload: 128,
  verifyClient: ({ origin, req }) =>
    origin === "https://appassets.androidplatform.net" ||
    origin === (secure ? "https://" : "http://") + req.headers.host,
}).on("connection", (socket, req) => {
  const params = new URL(req.url, "http://localhost").searchParams;
  const code = params.get("room"),
    size = Number(params.get("size") || 2);
  if (![2, 3, 4, 6].includes(size)) return socket.close(1008, "Invalid size");
  if (!/^[A-Z0-9]{4,10}$/.test(code || ""))
    return socket.close(1008, "Invalid room");
  const room = rooms.get(code) || {
    size,
    players: [],
    scores: Array(size === 6 ? 2 : size).fill(0),
  };
  if (size !== room.size) return socket.close(1008, "Room mode mismatch");
  const side = (i) => (size === 6 ? i % 2 : i);
  if (room.players.length >= size) return socket.close(1008, "Room full");
  rooms.set(code, room);
  const id = room.players.push(socket) - 1;
  const broadcast = (type) =>
    room.players.forEach((p, i) =>
      p.send(
        JSON.stringify({
          type,
          size,
          count: room.players.length,
          team: side(i),
          me: room.scores[side(i)],
          them: Math.max(...room.scores.filter((_, j) => j !== side(i))),
        }),
      ),
    );
  const finish = (type) => {
    if (room.finished) return;
    room.finished = true;
    clearTimeout(room.timer);
    rooms.delete(code);
    broadcast(type);
    room.players.forEach((p) => p.close());
  };
  if (id < size - 1) {
    broadcast("wait");
    clearTimeout(room.timer);
    room.timer = setTimeout(() => finish("timeout"), 90000);
  } else {
    clearTimeout(room.timer);
    room.started = Date.now();
    room.timer = setTimeout(() => finish("end"), 60000);
    broadcast("start");
  }
  let previous = 0;
  socket.on("message", (data) => {
    const now = Date.now();
    if (
      !room.started ||
      room.finished ||
      now - room.started >= 60000 ||
      now - previous < 650 ||
      data.toString() !== "tag"
    )
      return;
    previous = now;
    if (++room.scores[side(id)] >= 15) finish("end");
    else broadcast("score");
  });
  socket.on("error", () => socket.terminate());
  socket.on("close", () => finish("left"));
});
server.listen(8080, secure ? "0.0.0.0" : "127.0.0.1", () =>
  console.log("RealWars listening on 8080"),
);
