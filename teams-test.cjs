const WS = require("ws"),
  assert = require("node:assert/strict");
const timer = setTimeout(() => {
  throw Error("Room test timed out");
}, 6500);
async function test(size) {
  const clients = [],
    scores = [];
  const join = () =>
    new WS("ws://127.0.0.1:8080/match?room=PLAY" + size + "&size=" + size, {
      origin: "https://appassets.androidplatform.net",
    });
  await new Promise((resolve) => {
    for (let i = 0; i < size; i++) {
      const p = join();
      clients.push(p);
      p.on("message", (data) => {
        const m = JSON.parse(data);
        if (m.type === "start" && m.team === 0) {
          p.send("tag");
          p.send("tag");
        }
        if (m.type === "score") {
          scores[i] = m;
          if (
            scores.filter(Boolean).length === size &&
            scores.every((s) => s.me + s.them === (size === 6 ? 3 : 1))
          )
            resolve();
        }
      });
    }
  });
  const extra = join();
  await new Promise((resolve) =>
    extra.on("close", (code) => {
      assert.equal(code, 1008);
      resolve();
    }),
  );
  assert.equal(scores.filter((s) => s.me > 0).length, size === 6 ? 3 : 1);
  clients.forEach((p) => p.close());
  console.log(
    size,
    "players, score attribution, rate limiting and capacity OK",
  );
}
(async () => {
  for (let size of [3, 4, 6]) await test(size);
  clearTimeout(timer);
})();
