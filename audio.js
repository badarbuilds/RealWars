import clips from "./public/audio/samples.js";

const buses = new WeakMap();

// Decode once, on the first user gesture. Embedding supports offline file URLs.
export function preload(ctx) {
  if (!ctx || ctx.state === "closed") return;
  if (buses.has(ctx)) return buses.get(ctx).ready;
  const output = ctx.createDynamicsCompressor();
  output.threshold.value = -13;
  output.knee.value = 6;
  output.ratio.value = 6;
  output.attack.value = 0.002;
  output.release.value = 0.12;
  output.connect(ctx.destination);
  const buffers = new Map();
  const ready = Promise.all(
    Object.entries(clips).map(async ([id, data]) => {
      try {
        const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
        buffers.set(id, await ctx.decodeAudioData(bytes.buffer));
      } catch (error) {
        console.warn("Cannot decode sample", id, error);
      }
    }),
  );
  buses.set(ctx, { output, buffers, ready });
  return ready;
}

// Ordered to match the equipment selector, with distinct attack and tail layers.
const profiles = [
  ["long-1", 1.27, "blast-1"],
  ["long-2", 1.08, "heavy-1"],
  ["long-1", 1.18, "blast-3"],
  ["long-2", 0.98, "heavy-2"],
  ["long-1", 1.32, "blast-5"],
  ["long-2", 1.31, "blast-3"],
  ["long-1", 1.21, "blast-5"],
  ["blast-1", 1.24, "long-2"],
  ["blast-3", 1.44, "long-1"],
  ["blast-5", 1.09, "long-2"],
  ["blast-1", 1.47, "long-1"],
  ["blast-3", 1.25, "long-2"],
  ["boom-1", 0.95, "blast-5"],
  ["boom-2", 1.01, "blast-1"],
  ["boom-1", 1.08, "blast-3"],
  ["long-1", 0.97, "boom-2"],
  ["long-2", 0.94, "boom-1"],
  ["boom-1", 0.84, "heavy-2"],
  ["long-1", 1.08, "heavy-1"],
  ["long-2", 1.04, "heavy-2"],
  ["blast-3", 1.2, "long-1"],
  ["blast-1", 1.02, "long-2"],
  ["long-2", 1.06, "boom-2"],
];

export async function effect(ctx, kind, gunIndex = 0) {
  if (!ctx || ctx.state === "closed") return;
  await preload(ctx);
  if (ctx.state === "closed") return;
  const { output, buffers } = buses.get(ctx);
  const now = ctx.currentTime;
  function play(id, volume, speed = 1, delay = 0) {
    const buffer = buffers.get(id);
    if (!buffer) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = speed;
    const level = ctx.createGain();
    level.gain.value = volume;
    source.connect(level).connect(output);
    source.start(now + delay, 0.02);
    source.onended = () => {
      source.disconnect();
      level.disconnect();
    };
  }
  switch (kind) {
    case "shot": {
      const [body, rate, tail] = profiles[gunIndex] ?? profiles[0];
      const speed = rate * (0.975 + Math.random() * 0.05);
      const automatic = gunIndex < 12 || gunIndex === 18 || gunIndex === 19;
      play(automatic ? "MachineGun" : "Gun", 0.62, speed);
      play(body, 0.48, speed);
      play(tail, 0.28, speed * 0.89, 0.008);
      play("click-snap-firm", 0.28, 1.09, 0.068);
      break;
    }
    case "ready":
      play("roger-1", 0.83);
      break;
    case "hit":
      play("wall-1", 0.54, 1.35, 0.04);
      break;
    case "damage":
      play("ram-1", 0.67, 0.81);
      play("heavy-2", 0.43, 0.92);
      break;
    case "reload":
      play("click-latch-firm", 0.86);
      play("click-clip-firm", 0.69, 0.74, 0.19);
      play("click-snap-firm", 0.82, 0.68, 0.68);
      play("click-latch-firm", 0.87, 0.86, 0.95);
      play("click-clip-firm", 0.77, 0.95, 1.06);
      break;
    case "win":
      play("celebration-applause-small", 0.52);
      break;
  }
}
