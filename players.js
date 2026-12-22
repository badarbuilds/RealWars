// Only cropped, downscaled frames are processed by the local model.
const frame = document.createElement("canvas"),
  ctx = frame.getContext("2d", { willReadFrequently: true });
let worker,
  busy = false,
  last = 0,
  boxes = [],
  sent = 0;
export function stopDetector() {
  worker?.terminate();
  worker = null;
  boxes = [];
  busy = false;
  last = 0;
  frame.width = 0;
}
export function detect(video, aimX, aimY, zoom, fail) {
  const now = performance.now();
  if (!worker) {
    worker = new Worker("pose.js");
    worker.onerror = () => fail("Player detector failed to load");
    worker.onmessage = ({ data }) => {
      busy = false;
      if (data.error) {
        fail(data.error);
        return;
      }
      boxes = data.poses.map((p) => p.slice(51, 55));
      last = sent;
    };
  }
  if (!busy && now - sent > 80 && video.videoWidth) {
    busy = true;
    sent = now;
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
    worker.postMessage(data, [data.data.buffer]);
  }
  if (!last) return null;
  if (now - last > 650) return false;
  const x = aimX / innerWidth,
    y = aimY / innerHeight;
  return boxes.some(
    ([top, left, bottom, right]) =>
      x > left && x < right && y > top + 0.15 * (bottom - top) && y < bottom,
  );
}
