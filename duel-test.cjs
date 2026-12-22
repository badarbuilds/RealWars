const WS = require("ws"),
  assert = require("node:assert/strict");
const connect = () =>
  new WS("ws://127.0.0.1:8080/match?room=TEST" + process.pid, {
    origin: "http://127.0.0.1:8080",
  });
const timer = setTimeout(() => process.exit(1), 7000);
const a = connect();
a.on("message", (raw) => {
  const msg = JSON.parse(raw);
  if (msg.type === "wait") {
    const b = connect();
    b.on("message", (data) => {
      const reply = JSON.parse(data);
      if (reply.type === "score") {
        assert.equal(reply.them, 1);
        b.close();
      }
    });
  }
  if (msg.type === "start") a.send("tag");
  if (msg.type === "left") {
    assert.equal(msg.me, 1);
    clearTimeout(timer);
    console.log("Room pairing, score sync and disconnect passed");
  }
});
