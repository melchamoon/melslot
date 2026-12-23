// Curves shared by the SKY BONUS stages. Every one runs from 0 to 1.
export const clamp = (value: number, low = 0, high = 1) =>
  Math.min(high, Math.max(low, value));
export const mix = (from: number, to: number, share: number) =>
  from + (to - from) * share;
/** Progress through a window of the timeline, held at both ends. */
export const span = (time: number, start: number, length: number) =>
  length > 0 ? clamp((time - start) / length) : time >= start ? 1 : 0;
export const smooth = (t: number) => t * t * (3 - 2 * t);
export const easeIn = (t: number) => t * t * t;
export const easeOut = (t: number) => 1 - (1 - t) ** 3;
export const quintOut = (t: number) => 1 - (1 - t) ** 5;
export const backOut = (t: number, over = 1.9) =>
  1 + (over + 1) * (t - 1) ** 3 + over * (t - 1) ** 2;
/** Ring down around 1 after an impact. */
export const spring = (t: number, bounces = 2.5, damping = 5) =>
  1 - Math.exp(-damping * t) * Math.cos(t * Math.PI * 2 * bounces);
/** A hit that is strongest on its first frame. */
export const decay = (time: number, half: number) =>
  time < 0 ? 0 : 0.5 ** (time / half);

// Smooth noise for idle drift and shakes, repeatable for one seed.
const hash = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};
export function drift(time: number, seed = 0) {
  const at = Math.floor(time);
  const share = smooth(time - at);
  return mix(hash(at + seed * 57), hash(at + 1 + seed * 57), share) * 2 - 1;
}

export const random = (low = 0, high = 1) => low + Math.random() * (high - low);
export const pick = <T>(list: readonly T[]) =>
  list[Math.floor(Math.random() * list.length)];
