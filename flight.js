import * as T from "three";

// Positions are offsets in metres from the selected floor point. This path
// depends on elapsed simulation time, never the live viewer pose.
export function flight(out, placement, i, seconds) {
  const boss = i === 4;
  const angle = seconds * (boss ? 0.85 : 0.65 + i * 0.09) + i * 1.9;
  const reach = Math.min(1.3, placement.distance * 0.31);
  // The scout breaks formation, passes beside the original player position
  // and loops behind it. This origin stays fixed when the phone turns.
  if (i === 1 && placement.eye) {
    const phase = (seconds % 24) / 24;
    const weight =
      T.MathUtils.smoothstep(phase, 0.1, 0.26) *
      (1 - T.MathUtils.smoothstep(phase, 0.76, 0.98));
    const angle = T.MathUtils.smoothstep(phase, 0.1, 0.98) * Math.PI * 2;
    const radius = Math.min(1.9, placement.distance * 0.64);
    const orbit = new T.Vector3(
      radius * Math.sin(angle),
      -0.1 + 0.15 * Math.sin(seconds),
      -radius * Math.cos(angle),
    )
      .applyQuaternion(placement.rotation)
      .add(placement.eye);
    return flight(out, { ...placement, eye: null }, i, seconds).lerp(
      orbit,
      weight,
    );
  }
  return out
    .set(
      (boss ? 0 : i % 2 ? 0.46 : -0.46) +
        Math.sin(angle) * (boss ? 0.55 : 0.24),
      (boss ? 1.25 : i < 2 ? 1.57 : 0.91) + 0.15 * Math.sin(angle * 2.4),
      reach * (0.53 + 0.39 * Math.cos(angle)),
    )
    .applyQuaternion(placement.rotation)
    .add(placement.position);
}

export function direction(view, target) {
  const v = new T.Vector3().copy(target).applyMatrix4(view.matrixWorldInverse);
  if (v.z >= 0) return v.x > 0 ? "TURN RIGHT" : "TURN LEFT";
  v.applyMatrix4(view.projectionMatrix);
  if (Math.abs(v.x) > 1) return v.x > 0 ? "TURN RIGHT" : "TURN LEFT";
  if (Math.abs(v.y) > 1) return v.y > 0 ? "LOOK UP" : "LOOK DOWN";
  return "";
}
