const fs = require("node:fs"),
  { WebSocketServer } = require("ws");
const serve = (req, res) => {
  const file = {
    "/": "index.html",
    "/index.html": "index.html",
    "/bundle.js": "bundle.js",
  }[req.url];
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
    origin === (secure ? "https://" : "http://") + req.headers.host,
}).on("connection", (socket, req) => {
  const code = new URL(req.url, "http://localhost").searchParams.get("room");
  if (!/^[A-Z0-9]{4,10}$/.test(code || ""))
    return socket.close(1008, "Invalid room");
  const room = rooms.get(code) || { players: [], scores: [0, 0] };
  if (room.players.length >= 2) return socket.close(1008, "Room full");
  rooms.set(code, room);
  const id = room.players.push(socket) - 1;
  const broadcast = (type) =>
    room.players.forEach((p, i) =>
      p.send(
        JSON.stringify({ type, me: room.scores[i], them: room.scores[1 - i] }),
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
  if (id === 0) {
    socket.send('{"type":"wait"}');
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
      now - previous < 200 ||
      data.toString() !== "tag"
    )
      return;
    previous = now;
    if (++room.scores[id] >= 15) finish("end");
    else broadcast("score");
  });
  socket.on("error", () => socket.terminate());
  socket.on("close", () => finish("left"));
});
server.listen(8080, secure ? "0.0.0.0" : "127.0.0.1", () =>
  console.log("RealWars listening on 8080"),
);
