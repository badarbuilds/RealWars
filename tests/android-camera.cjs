const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
    args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
  });
  try {
    const p = await b.newPage({
      viewport: { width: 820, height: 410 },
      hasTouch: true,
    });
    p.on("pageerror", (e) => {
      throw e;
    });
    await p.route("https://appassets.androidplatform.net/**", (r) =>
      r.fulfill({
        path: r.request().url().endsWith(".js") ? "bundle.js" : "index.html",
      }),
    );
    await p.addInitScript(() => {
      window.allow = false;
      window.GameCamera = {
        ask() {
          cameraReply(allow);
        },
        begin() {
          window.running = true;
        },
        end() {
          window.running = false;
        },
      };
      let placed = false;
      window.marks = [];
      window.Spatial = {
        mark() {
          marks.push([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, -3, 1]);
        },
        place() {
          placed = true;
        },
        read() {
          return JSON.stringify({
            tracking: true,
            marks,
            placed,
            point: [0, -1.45, -3],
            view: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
            projection: [
              1, 0, 0, 0, 0, 1.8, 0, 0, 0, 0, -1, -1, 0, 0, -0.08, 0,
            ],
          });
        },
      };
      navigator.mediaDevices.getUserMedia = async () => {
        let c = document.createElement("canvas"),
          g = c.getContext("2d");
        g.fillStyle = "#65948b";
        g.fillRect(0, 0, 300, 150);
        window.feed = c;
        return c.captureStream(20);
      };
    });
    p.setDefaultTimeout(60000);
    await p.goto("https://appassets.androidplatform.net/index.html");
    await p.tap("#room");
    await p.waitForFunction(() =>
      document.querySelector("#info").innerText.includes("Camera blocked"),
    );
    console.log("denial OK");
    await p.evaluate(() => (window.allow = true));
    await p.tap("#room");
    await p.waitForFunction(() =>
      document.querySelector("#hint").innerText.includes("place"),
    );
    await p.tap("#fire");
    await p.waitForFunction(() =>
      document.querySelector("#hint").innerText.includes("WAVE"),
    );
    await p.tap("#fire");
    await p.waitForFunction(() => marks.length > 0);
    console.log("Native impact request and pose OK");
    await p.tap("#quit");
    assert.equal(await p.evaluate(() => window.running), false);
    console.log("native bridge placement and camera shutdown OK");
    await p.tap("#range");
    await p.waitForSelector("video:visible");
    await p.screenshot({ path: "/tmp/drills.jpg" });
    assert.equal(b.contexts()[0].pages().length, 1);
    await p.tap("#quit");
    console.log("live drills OK");
  } finally {
    await b.close();
  }
})();
