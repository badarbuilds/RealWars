// MoveNet keypoints use normalized (y, x, confidence) triples. Sample an
// inset quadrilateral to avoid the arms, neckline, belt and background.
export function classifyShirt(pose, image) {
  const { width, height, data } = image;
  const points = [5, 6, 11, 12].map((i) => {
    const [y, x, score] = pose.slice(i * 3, i * 3 + 3);
    return { x: x * width, y: y * height, score };
  });
  if (
    !points.every(
      (p) =>
        p.score >= 0.3 && p.x >= 0 && p.y >= 0 && p.x < width && p.y < height,
    )
  )
    return "";
  const [a, b, c, d] = points;
  // Reject foreshortened, crossed or very small torsos.
  if (
    Math.abs(b.x - a.x) < 6 ||
    Math.abs(d.x - c.x) < 3 ||
    (b.x - a.x) * (d.x - c.x) <= 0 ||
    c.y - a.y < 8 ||
    d.y - b.y < 8
  )
    return "";

  const lerp = (a, b, t) => a + (b - a) * t;
  let blue = 0,
    amber = 0;
  for (let j = 0; j < 9; j++) {
    const t = 0.16 + 0.08 * j;
    for (let i = 0; i < 9; i++) {
      const u = 0.14 + 0.09 * i;
      const x = lerp(lerp(a.x, b.x, u), lerp(c.x, d.x, u), t);
      const y = lerp(lerp(a.y, b.y, u), lerp(c.y, d.y, u), t);
      const k = (Math.floor(y) * width + Math.floor(x)) * 4;
      const r = data[k],
        g = data[k + 1],
        bChannel = data[k + 2];
      // Saturated blue (roughly 200–250°) or yellow/orange (23–62°).
      // Reject white, desaturated skin tones, dark shadows and red.
      if (
        bChannel >= 58 &&
        r <= bChannel * 0.58 &&
        g <= r + (bChannel - r) * 0.68 &&
        g >= r - (bChannel - r) * 0.18
      )
        blue++;
      if (
        r >= 78 &&
        bChannel <= r * 0.35 &&
        g >= bChannel + (r - bChannel) * 0.38 &&
        g <= r * 1.03
      )
        amber++;
    }
  }
  if (blue >= 49 && amber <= 8) return "BLUE";
  if (amber >= 49 && blue <= 8) return "AMBER";
  return "";
}

let frame,
  ctx,
  worker,
  busy = false,
  last = 0,
  boxes = [],
  sent = 0,
  status = "",
  submitted,
  received;

export function teamStatus() {
  return status;
}

export function stopDetector() {
  worker?.terminate();
  worker = null;
  boxes = [];
  busy = false;
  last = sent = 0;
  status = "";
  submitted = received = null;
  if (frame) frame.width = 0;
}

export function detect(video, aimX, aimY, zoom, fail, team) {
  status = "";
  const now = performance.now();
  const teams = team === "BLUE" || team === "AMBER";
  if (!worker) {
    frame ??= document.createElement("canvas");
    ctx ??= frame.getContext("2d", { willReadFrequently: true });
    const current = (worker = new Worker("pose.js"));
    current.onerror = () => {
      if (worker === current) fail("Player detector failed to load");
    };
    current.onmessage = ({ data }) => {
      if (worker !== current) return;
      busy = false;
      if (data.error) {
        boxes = [];
        fail(data.error);
        return;
      }
      boxes = data.poses.map((p, i) => ({
        bounds: p.slice(51, 55),
        shirt: data.shirts?.[i],
      }));
      last = sent;
      received = submitted;
    };
  }
  if (!video.videoWidth || !video.videoHeight || video.readyState < 2)
    return null;
  if (!busy && now - sent > 80) {
    busy = true;
    sent = now;
    submitted = { zoom, width: innerWidth, height: innerHeight, teams };
    const aspect = innerWidth / innerHeight;
    frame.width = aspect >= 1 ? 256 : Math.max(64, Math.round(8 * aspect) * 32);
    frame.height =
      aspect <= 1 ? 256 : Math.max(64, Math.round(8 / aspect) * 32);
    const scale =
      Math.max(innerWidth / video.videoWidth, innerHeight / video.videoHeight) *
      zoom;
    const w = innerWidth / scale,
      h = innerHeight / scale;
    ctx.drawImage(
      video,
      (video.videoWidth - w) / 2,
      (video.videoHeight - h) / 2,
      w,
      h,
      0,
      0,
      frame.width,
      frame.height,
    );
    const data = ctx.getImageData(0, 0, frame.width, frame.height);
    worker.postMessage({ image: data, teams }, [data.data.buffer]);
  }
  if (!last || teams !== received.teams) return null;
  if (
    now - last > 650 ||
    innerWidth !== received.width ||
    innerHeight !== received.height
  )
    return false;
  // Reproject aim to the exact zoom used for the most recent inference.
  const x = 0.5 + ((aimX / innerWidth - 0.5) * received.zoom) / zoom,
    y = 0.5 + ((aimY / innerHeight - 0.5) * received.zoom) / zoom;
  const targets = boxes.filter(
    ({ bounds: [top, left, bottom, right] }) =>
      x > left && x < right && y > top + 0.15 * (bottom - top) && y < bottom,
  );
  if (!teams || !targets.length) return targets.length > 0;
  const opponent = team === "BLUE" ? "AMBER" : "BLUE";
  // A friendly or unidentified person in the line of sight vetoes the hit.
  if (targets.some((p) => p.shirt === team)) status = "friendly";
  else if (targets.some((p) => p.shirt !== opponent)) status = "unknown";
  else status = "enemy";
  return status === "enemy";
}
