import assert from "node:assert/strict";
import { test } from "node:test";
import { classifyShirt, detect, stopDetector, teamStatus } from "./players.js";

function pose() {
  const row = Array(56).fill(0);
  for (const [i, y, x] of [
    [5, 0.2, 0.8],
    [6, 0.2, 0.2],
    [11, 0.8, 0.7],
    [12, 0.8, 0.3],
  ])
    row.splice(3 * i, 3, y, x, 0.9);
  row.splice(51, 5, 0.1, 0.1, 0.95, 0.9, 0.85);
  return row;
}
const blue = [25, 73, 198],
  amber = [234, 145, 12];
function image(pixel) {
  const width = 96,
    height = 128,
    data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      data.set([...pixel(x / width, y / height), 255], (y * width + x) * 4);
  return { width, height, data };
}
test("blue, orange and yellow shirts, mixed lighting and background", () => {
  for (const rgb of [blue, [0, 0, 92], [10, 150, 230], [0, 0, 255]])
    assert.equal(
      classifyShirt(
        pose(),
        image(() => rgb),
      ),
      "BLUE",
    );
  for (const rgb of [amber, [255, 255, 0], [255, 108, 0], [128, 88, 10]])
    assert.equal(
      classifyShirt(
        pose(),
        image(() => rgb),
      ),
      "AMBER",
    );
  const crop = image((x, y) =>
    x > 0.27 && x < 0.73 && y > 0.28 && y < 0.71
      ? blue.map((c) => c * (0.5 + y / 2))
      : amber,
  );
  assert.equal(classifyShirt(pose(), crop), "BLUE");
});
test("reject ambiguous colors, conflicting jerseys, poor geometry or confidence", () => {
  for (const rgb of [
    [255, 32, 0],
    [0, 255, 0],
    [0, 255, 255],
    [255, 255, 255],
    [205, 150, 112],
    [0, 12, 36],
    [130, 30, 200],
  ])
    assert.equal(
      classifyShirt(
        pose(),
        image(() => rgb),
      ),
      "",
    );
  assert.equal(
    classifyShirt(
      pose(),
      image((x) => (x < 0.35 ? amber : blue)),
    ),
    "",
  );
  for (const [i, value] of [
    [17, 0.29],
    [20, 0],
    [33, -0.01],
    [36, 0.21],
    [37, 0.72],
    [38, NaN],
  ]) {
    let row = pose();
    row[i] = value;
    assert.equal(
      classifyShirt(
        row,
        image(() => blue),
      ),
      "",
    );
  }
});
test("aim checks, friendly veto, stale frame rejection and non-team behavior", () => {
  let worker,
    now = 100;
  Object.assign(globalThis, {
    innerWidth: 320,
    innerHeight: 640,
    Worker: class {
      constructor() {
        worker = this;
      }
      terminate() {}
      postMessage(data) {
        this.teams = data.teams;
      }
    },
    document: {
      createElement() {
        return {
          getContext() {
            return {
              drawImage() {},
              getImageData() {
                return { data: new Uint8Array(4) };
              },
            };
          },
        };
      },
    },
    performance: { now: () => now },
  });
  const aim = (team = "BLUE", y = 320, zoom = 1) =>
    detect(
      { videoWidth: 640, videoHeight: 480, readyState: 4 },
      160,
      y,
      zoom,
      assert.fail,
      team,
    );
  const send = (...shirts) =>
    worker.onmessage({ data: { poses: shirts.map(pose), shirts } });
  assert.equal(aim(), null);
  assert.equal(worker.teams, true);
  for (const [shirts, team, status] of [
    [["AMBER"], "BLUE", "enemy"],
    [["BLUE"], "AMBER", "enemy"],
    [["BLUE"], "BLUE", "friendly"],
    [["AMBER"], "AMBER", "friendly"],
    [["AMBER", "BLUE"], "BLUE", "friendly"],
    [["AMBER", ""], "BLUE", "unknown"],
    [[""], "BLUE", "unknown"],
    [["INVALID"], "AMBER", "unknown"],
    [[], "AMBER", ""],
  ]) {
    send(...shirts);
    assert.equal(aim(team), status === "enemy");
    assert.equal(teamStatus(), status);
  }
  send("AMBER");
  assert.equal(aim("BLUE", 90), false);
  assert.equal(teamStatus(), "");
  assert.equal(aim("BLUE", 90, 2), true);
  now += 680;
  assert.equal(aim(), false);
  assert.equal(teamStatus(), "");
  stopDetector();
  now += 90;
  assert.equal(aim(""), null);
  assert.equal(worker.teams, false);
  send("");
  assert.equal(aim(""), true);
  assert.equal(teamStatus(), "");
  stopDetector();
});
