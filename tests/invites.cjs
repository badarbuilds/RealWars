const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({
    executablePath: "/usr/bin/chromium",
    args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
  });
  try {
    const p = await b.newPage({
      viewport: { width: 850, height: 408 },
      hasTouch: true,
      isMobile: true,
    });
    p.setDefaultTimeout(60000);
    p.on("pageerror", (e) => {
      throw e;
    });
    await p.addInitScript(() => {
      window.turn = false;
      window.sent = [];
      window.Nearby = {
        start() {
          setTimeout(
            () =>
              onNearbyEvent({
                type: "peers",
                peers: [
                  { name: "Galaxy A55", id: "1111" },
                  { name: "Pixel 8", id: "2222" },
                  { name: "Moto Edge", id: "3333" },
                ],
              }),
            100,
          );
        },
        stop() {},
        invite(id, code) {
          sent.push(id);
        },
        accept(id) {
          onNearbyEvent({ type: "accepted", code: "ABC123456789", id });
        },
        decline(id) {
          window.rejected = id;
        },
      };

      window.Attitude = {
        enable() {},
        read() {
          return turn ? "0,-0.7071068,0,0.7071068,0" : "0,0,0,1,0";
        },
      };
      const event = (type, count = 6, me = 0) =>
        window.onLanEvent({
          type,
          count,
          size: 6,
          team: 0,
          id: 0,
          me,
          them: 0,
          code: "AB123CD45678",
        });
      window.Lan = {
        host: (n) => event("wait", 1),
        leave() {},
        start() {
          event("start");
        },
        join: (c) => {
          window.joined = c;
          event("wait");
        },
        tag() {},
      };
      window.emit = event;
      navigator.mediaDevices.getUserMedia = async () => {
        let c = document.createElement("canvas"),
          g = c.getContext("2d");
        g.fillStyle = "#65948b";
        g.fillRect(0, 0, 300, 150);
        window.feed = c;
        return c.captureStream(20);
      };
    });
    await p.goto("http://127.0.0.1:8080/");
    await p.waitForTimeout(2500);
    await p.screenshot({ path: "/tmp/home2.jpg" });
    await p.tap("#join");
    await p.selectOption("#size", "6");
    await p.screenshot({ path: "/tmp/near.jpg" });
    await p.tap("#peers button:first-child");
    await p.waitForSelector("#matchPanel:visible");
    assert(await p.isDisabled("#startMatch"));
    await p.tap("#peers button:nth-child(2)");
    assert.deepEqual(await p.evaluate(() => sent), ["1111", "2222"]);
    console.log("multi invites OK");
    await p.evaluate(() => emit("wait"));
    await p.waitForSelector("#startMatch:enabled");
    await p.screenshot({ path: "/tmp/lobby2.jpg" });
    await p.tap("#startMatch");
    await p.waitForSelector("#hud:visible");
    await p.evaluate(() => emit("end", 6, 15));
    await p.waitForSelector("#results:visible");
    console.log("Result", await p.innerText("#resultTitle"));
    await p.tap("#again");
    await p.evaluate(() =>
      onNearbyEvent({ type: "invite", id: "X", name: "Moto" }),
    );
    await p.tap("#decline");
    assert.equal(await p.evaluate(() => rejected), "X");
    await p.evaluate(() =>
      onNearbyEvent({ type: "invite", id: "Y", name: "Galaxy" }),
    );
    await p.tap("#accept");
    await p.waitForSelector("#matchPanel:visible");
    assert.equal(await p.evaluate(() => joined), "ABC123456789");
    await p.tap("#cancelMatch");
    console.log("accept/decline OK");
    await p.tap("#solo");
    await p.waitForFunction(() =>
      document.querySelector("#hint").innerText.includes("WAVE"),
    );
    await p.evaluate(() => (turn = true));
    await p.waitForFunction(() =>
      document.querySelector("#hint").innerText.includes("TURN LEFT"),
    );
    console.log("Yaw OK");
    await p.evaluate(() => (turn = false));
    await p.waitForFunction(
      () => !document.querySelector("#hint").innerText.includes("TURN LEFT"),
    );
    await p.tap("#quit");
    console.log("Exit OK");
  } finally {
    await b.close();
  }
})();
