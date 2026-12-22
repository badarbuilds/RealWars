// Reuse one noise buffer and one output limiter per Web Audio context.
const buses = new WeakMap();

function makeBus(ctx) {
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const out = ctx.createDynamicsCompressor();
  out.threshold.value = -12;
  out.knee.value = 8;
  out.ratio.value = 6;
  out.attack.value = 0.002;
  out.release.value = 0.14;
  out.connect(ctx.destination);
  return { noise, out };
}

export function effect(ctx, kind) {
  if (!ctx || ctx.state === "closed") return;
  if (!buses.has(ctx)) buses.set(ctx, makeBus(ctx));
  const { noise, out } = buses.get(ctx);
  const base = ctx.currentTime;
  const pitch = 0.965 + 0.07 * Math.random();

  function play(source, node, delay, length, peak, attack = 0.001) {
    const t = base + delay;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(peak, t + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t + length);
    node.connect(env).connect(out);
    source.start(t);
    source.stop(t + length + 0.005);
    source.onended = () => {
      source.disconnect();
      node.disconnect();
      env.disconnect();
    };
  }

  function tone(delay, length, from, to, peak, wave = "sine") {
    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(from, base + delay);
    osc.frequency.exponentialRampToValueAtTime(to, base + delay + length * 0.7);
    play(osc, osc, delay, length, peak);
  }

  function air(delay, length, freq, peak, attack) {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.playbackRate.value = 0.88 + Math.random() * 0.24;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = freq * pitch;
    filter.Q.value = 0.75;
    source.connect(filter);
    play(source, filter, delay, length, peak, attack);
  }

  function latch(t, strength) {
    air(t, 0.055, 3400, strength);
    tone(t, 0.04, 1380 * pitch, 690, strength * 0.22, "triangle");
    air(t + 0.013, 0.085, 910, strength * 0.8);
  }

  switch (kind) {
    case "shot":
      // Transient, pressure pulse, emitter sweep and staggered reflections.
      air(0, 0.057, 4700, 0.65);
      air(0.003, 0.26, 680, 0.75);
      tone(0, 0.22, 194 * pitch, 43, 0.68);
      tone(0, 0.104, 1600 * pitch, 140, 0.26, "triangle");
      latch(0.067, 0.28);
      air(0.092, 0.45, 1300, 0.16, 0.008);
      air(0.155, 0.6, 410, 0.17, 0.018);
      break;
    case "hit":
      air(0.028, 0.15, 2900, 0.42);
      tone(0.032, 0.16, 720, 605, 0.21);
      tone(0.063, 0.27, 1330, 1290, 0.16);
      tone(0.065, 0.14, 3015, 2920, 0.08);
      break;
    case "damage":
      air(0, 0.31, 260, 1);
      tone(0, 0.42, 133, 34, 0.72, "triangle");
      tone(0.089, 0.23, 394, 161, 0.2, "triangle");
      break;
    case "reload":
      latch(0, 0.4);
      air(0.09, 0.32, 1650, 0.32, 0.055);
      latch(0.27, 0.32);
      air(0.51, 0.3, 910, 0.39, 0.099);
      latch(0.67, 0.64);
      tone(0.68, 0.13, 190, 86, 0.32);
      air(0.88, 0.2, 2550, 0.23, 0.041);
      latch(1.035, 0.56);
      break;
    case "win":
      [392, 493.88, 587.33, 783.99].forEach((f, i) => {
        tone(0.1 + i * 0.115, 0.81, f, f, 0.22, "triangle");
        tone(0.11 + i * 0.115, 0.65, f * 2, f * 2, 0.065);
      });
      break;
  }
}
