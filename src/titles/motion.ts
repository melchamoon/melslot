import { easeIn, mix, overshoot, smooth, span } from "./math.ts";
import type { Pose, Shake, Sweep } from "./stage.ts";

/** Where the picture stands while it shakes, and how hard it still shakes. */
export function shaking(t: number, shakes: readonly Shake[]) {
  let [x, y, force] = [0, 0, 0];
  for (const [at, amount, decay = 9] of shakes) {
    if (t < at) continue;
    const since = t - at;
    const size = Math.exp(-since * decay) * amount;
    x += Math.sin(since * 71 + at * 9) * size;
    y += Math.cos(since * 83 + at * 5) * size;
    force += size;
  }
  return { x, y, force };
}

type Glance = {
  width?: number;
  strength?: number;
  /** Where the light starts and ends. */
  path?: readonly [number, number];
};
/** Light that travels across the letters, or nothing outside its time. */
export const passing = (
  t: number,
  from: number,
  to: number,
  { width = 1.1, strength = 1, path = [-11, 11] }: Glance = {},
): Sweep | undefined =>
  t < from || t > to
    ? undefined
    : { x: mix(path[0], path[1], span(t, from, to)), width, strength };
/** The same light again and again while a title waits for the lever. */
export const glancing = (
  t: number,
  from: number,
  every: number,
  look: Glance,
) => (t < from ? undefined : passing((t - from) % every, 0, 0.45, look));

const sides = {
  above: [0, 1],
  below: [0, -1],
  left: [-1, 0],
  right: [1, 0],
} as const;
type Landing = {
  from: "front" | keyof typeof sides;
  distance: number;
  /** Seconds in the air. */
  lasts: number;
  /** How far it bounces off the ground, or how much it squashes. */
  shock: number;
};
/** Comes in fast to land at a moment. */
export function land(
  t: number,
  at: number,
  { from, distance, lasts, shock }: Landing,
): Pose | undefined {
  if (t < at - lasts) return undefined;
  const fall = easeIn(span(t, at - lasts, at));
  const away = (1 - fall) * distance;
  const since = Math.max(0, t - at);
  const force = t < at ? 0 : shock * Math.exp(-14 * since);
  const alpha = Math.min(1, fall * 5 + 0.02);
  if (from === "front")
    return { z: away + force * Math.sin(40 * since), alpha };
  const [x, y] = sides[from];
  const squash = force * Math.cos(44 * since);
  return {
    x: x * away,
    y: y * away,
    high: 1 - squash,
    wide: 1 + 0.6 * squash,
    alpha,
  };
}
/** Springs up out of nothing around a moment. */
export function pop(t: number, at: number, lasts: number): Pose | undefined {
  if (t < at - lasts) return undefined;
  const grown = span(t, at - lasts, at + 0.09);
  return {
    scale: Math.max(0.01, overshoot(grown, 2.6)),
    alpha: Math.min(1, grown * 5),
  };
}
/** Height over the ground during a hop. */
export const hop = (t: number, at: number, lasts: number, height: number) => {
  const age = span(t, at, at + lasts);
  return height * 4 * age * (1 - age);
};
/** The title leaves past the glass, brightening on its way. */
export const leaving = (t: number, from: number, to: number) => ({
  z: easeIn(span(t, from, to)) * 11,
  alpha: 1 - span(t, mix(from, to, 0.45), to),
  white: smooth(span(t, mix(from, to, 0.22), mix(from, to, 0.72))),
});

const added = ["x", "y", "z", "swing", "roll", "heat", "white"] as const;
const multiplied = ["scale", "wide", "high", "alpha"] as const;
/** Several movements at once. The letter is not there without the first. */
export function together(first: Pose | undefined, ...others: readonly Pose[]) {
  if (!first) return undefined;
  const pose: Pose = { ...first };
  for (const other of others) {
    for (const key of added) {
      const move = other[key];
      if (move !== undefined) pose[key] = (pose[key] ?? 0) + move;
    }
    for (const key of multiplied) {
      const factor = other[key];
      if (factor !== undefined) pose[key] = (pose[key] ?? 1) * factor;
    }
  }
  return pose;
}
