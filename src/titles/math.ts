// Every frame of a title is a pure function of the time since the lever, so
// any moment can be drawn on its own. Nothing here touches the game's RNG.
export type Vec3 = readonly [number, number, number];
/** Sixteen numbers, column by column, as WebGL reads them. */
export type Matrix = readonly number[];

export const fullTurn = Math.PI * 2;
export const clamp = (x: number, low = 0, high = 1) =>
  Math.min(high, Math.max(low, x));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** How far t has come from one moment to another, 0 to 1. */
export const span = (t: number, from: number, to: number) =>
  clamp((t - from) / (to - from));

export const easeIn = (x: number) => x ** 3;
export const easeOut = (x: number) => 1 - (1 - x) ** 3;
export const smooth = (x: number) => x * x * (3 - 2 * x);
export const overshoot = (x: number, by: number) =>
  1 + (by + 1) * (x - 1) ** 3 + by * (x - 1) ** 2;
/** Jumps to 1 at a moment and dies away. */
export const strike = (t: number, at: number, decay: number) =>
  t < at ? 0 : Math.exp(-(t - at) * decay);

function hash(n: number) {
  let h = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 2 ** 32;
}
/** A fixed number from 0 to 1. The same spark always flies the same way. */
export const scatter = (seed: number, i: number, k: number) =>
  hash(seed * 7919 + i * 131 + k * 17 + 1);
/** A smooth random walk between -1 and 1. */
export function wander(x: number) {
  const i = Math.floor(x);
  return mix(hash(i), hash(i + 1), smooth(x - i)) * 2 - 1;
}

export function rgb(hex: string): Vec3 {
  const value = parseInt(hex.slice(1), 16);
  return [
    ((value >> 16) & 255) / 255,
    ((value >> 8) & 255) / 255,
    (value & 255) / 255,
  ];
}
export function hue(h: number, saturation: number): Vec3 {
  const channel = (n: number) => {
    const k = (n + (((h % 1) + 1) % 1) * 6) % 6;
    return 1 - saturation * clamp(Math.min(k, 4 - k));
  };
  return [channel(5), channel(3), channel(1)];
}

export function multiply(a: Matrix, b: Matrix): Matrix {
  const out: number[] = [];
  for (let column = 0; column < 4; column++)
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += a[k * 4 + row] * b[column * 4 + k];
      out.push(sum);
    }
  return out;
}

export type Placement = {
  x?: number;
  y?: number;
  z?: number;
  /** Rotation about each axis, in radians. */
  pitch?: number;
  swing?: number;
  roll?: number;
  scale?: number;
  /** Stretch across and up, on top of the scale. */
  wide?: number;
  high?: number;
  skew?: number;
};
export function place({
  x = 0,
  y = 0,
  z = 0,
  pitch = 0,
  swing = 0,
  roll = 0,
  scale = 1,
  wide = 1,
  high = 1,
  skew = 0,
}: Placement): Matrix {
  const [cx, sx] = [Math.cos(pitch), Math.sin(pitch)];
  const [cy, sy] = [Math.cos(swing), Math.sin(swing)];
  const [cz, sz] = [Math.cos(roll), Math.sin(roll)];
  const right = [cz * cy, sz * cy, -sy];
  const up = [cz * sy * sx - sz * cx, sz * sy * sx + cz * cx, cy * sx];
  const front = [cz * sy * cx + sz * sx, sz * sy * cx - cz * sx, cy * cx];
  return [
    ...right.map((v) => v * scale * wide),
    0,
    ...up.map((v, i) => (v + right[i] * skew) * scale * high),
    0,
    ...front.map((v) => v * scale),
    0,
    x,
    y,
    z,
    1,
  ];
}
/** The same movement about a point other than the middle of the LCD. */
export const placeAbout = (x: number, y: number, move: Placement) =>
  multiply(
    place({ ...move, x: x + (move.x ?? 0), y: y + (move.y ?? 0) }),
    place({ x: -x, y: -y }),
  );

export function invert(m: Matrix): Matrix {
  const [a, d, g, , b, e, h, , c, f, i, , x, y, z] = m;
  const minors = [
    [e * i - f * h, f * g - d * i, d * h - e * g],
    [c * h - b * i, a * i - c * g, b * g - a * h],
    [b * f - c * e, c * d - a * f, a * e - b * d],
  ];
  const scale =
    1 / (a * minors[0][0] + b * minors[0][1] + c * minors[0][2] || 1e-9);
  const [p, q, r] = minors.map((row) => row.map((v) => v * scale));
  const back = (k: number) => -(p[k] * x + q[k] * y + r[k] * z);
  return [...p, 0, ...q, 0, ...r, 0, back(0), back(1), back(2), 1];
}
