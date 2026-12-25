// Flames that rise from the ring. Each cell looks down for the hottest part of
// the ring below it, and noise tears the tongues apart. The picture is small and
// soft, so it costs little to work out again for every frame.
import { clamp, fraction, tau, trait } from "./light.ts";

/** Radius of the bright band and of the whole ring, in cqw. */
export const band = 4.33;
export const rim = 5.65;

const cells = 80;
const cell = 0.25;
/** Where the picture lies around the centre of the ring, in cqw. */
export const fireBox = { x: -10, y: -13.4, size: cells * cell };
/** Steps down from a cell, each two cells long. */
const steps = 12;
const stride = 2;
const area = cells * cells;

const size = 128;
const wrap = size - 1;
const field = (() => {
  const out = new Float32Array(size * size);
  for (const [knots, share] of [
    [8, 0.5],
    [16, 0.3],
    [32, 0.2],
  ]) {
    const values = Array.from({ length: knots * knots }, (_, i) =>
      trait(i * 1.7 + knots),
    );
    const at = (x: number, y: number) =>
      values[(y % knots) * knots + (x % knots)];
    const smooth = (x: number) => x * x * (3 - 2 * x);
    for (let i = 0; i < out.length; i++) {
      const x = ((i % size) / size) * knots;
      const y = (Math.floor(i / size) / size) * knots;
      const [left, top] = [Math.floor(x), Math.floor(y)];
      const [u, v] = [smooth(x - left), smooth(y - top)];
      const upper = at(left, top) * (1 - u) + at(left + 1, top) * u;
      const lower = at(left, top + 1) * (1 - u) + at(left + 1, top + 1) * u;
      out[i] += share * (upper * (1 - v) + lower * v);
    }
  }
  return out;
})();
function noise(x: number, y: number) {
  const left = Math.floor(x);
  const top = Math.floor(y);
  const u = x - left;
  const v = y - top;
  const x0 = left & wrap;
  const x1 = (left + 1) & wrap;
  const y0 = (top & wrap) * size;
  const y1 = ((top + 1) & wrap) * size;
  const upper = field[y0 + x0] * (1 - u) + field[y0 + x1] * u;
  const lower = field[y1 + x0] * (1 - u) + field[y1 + x1] * u;
  return upper * (1 - v) + lower * v;
}

function palette(stops: readonly (readonly [at: number, color: string])[]) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 1;
  const c = canvas.getContext("2d");
  if (!c) return new Uint32Array(256);
  const colors = c.createLinearGradient(0, 0, 256, 0);
  for (const [at, color] of stops) colors.addColorStop(at, color);
  c.fillStyle = colors;
  c.fillRect(0, 0, 256, 1);
  return new Uint32Array(c.getImageData(0, 0, 256, 1).data.buffer);
}

interface Style {
  colors: Uint32Array;
  /** Speed of the noise, and how far calm and wild tongues reach. */
  flow: number;
  reach: readonly [number, number];
  /** Brightness without and with noise. */
  body: readonly [number, number];
}
interface Fire extends Style {
  image: HTMLCanvasElement;
  c: CanvasRenderingContext2D;
  data: ImageData;
  pixels: Uint32Array;
  /** Heat of the ring in each cell, and the percent of the turn it lies at. */
  heat: Float32Array;
  turn: Uint8Array;
  /** The cells that burn at all, and those the flames can reach. */
  source: number[];
  reached: number[];
}
function light(radius: number, width: number, style: Style): Fire | undefined {
  const image = document.createElement("canvas");
  image.width = image.height = cells;
  const c = image.getContext("2d");
  if (!c) return undefined;
  const data = c.createImageData(cells, cells);
  const heat = new Float32Array(area);
  const turn = new Uint8Array(area);
  const source: number[] = [];
  for (let i = 0; i < area; i++) {
    const x = fireBox.x + ((i % cells) + 0.5) * cell;
    const y = fireBox.y + (Math.floor(i / cells) + 0.5) * cell;
    heat[i] = Math.exp(-(((Math.hypot(x, y) - radius) / width) ** 2));
    turn[i] = 100 * fraction((Math.atan2(y, x) + Math.PI / 2) / tau + 1);
    if (heat[i] > 0.02) source.push(i);
    else heat[i] = 0;
  }
  const reached: number[] = [];
  for (let i = 0; i < area; i++) {
    let hot = false;
    for (let k = 0; k < steps && !hot; k++)
      for (let lean = -k; lean <= k && !hot; lean++)
        hot = heat[i + k * stride * cells + lean] > 0.03;
    if (hot) reached.push(i);
  }
  const pixels = new Uint32Array(data.data.buffer);
  return { ...style, image, c, data, pixels, heat, turn, source, reached };
}

const red = {
  colors: [
    [0, "#5a000800"],
    [0.14, "#8c000e30"],
    [0.3, "#c9041699"],
    [0.5, "#f01a10e6"],
    [0.7, "#ff4214f8"],
    [0.87, "#ff9a2cff"],
    [1, "#ffe9a8ff"],
  ],
  flow: 36,
  reach: [0.16, 1.25],
  body: [0.7, 0.5],
} as const;
const gold = {
  colors: [
    [0, "#7a3c0000"],
    [0.14, "#c96a0040"],
    [0.32, "#ee8f0c90"],
    [0.55, "#ffb91ed0"],
    [0.8, "#ffdc6af0"],
    [1, "#fff6ccff"],
  ],
  flow: 19,
  reach: [0.16, 0.95],
  body: [0.62, 0.42],
} as const;
const kinds = {
  /** Round the whole ring, behind it. */
  wrap: () => light(rim - 0.1, 1.05, { ...red, colors: palette(red.colors) }),
  aura: () => light(rim - 0.1, 1.05, { ...gold, colors: palette(gold.colors) }),
  /** Only over the part that is filled. */
  blaze: () =>
    light(band + 0.15, 0.86, { ...red, colors: palette(red.colors) }),
};
export type FireKind = keyof typeof kinds;
const lit = new Map<FireKind, Fire | undefined>();
function fire(kind: FireKind) {
  if (!lit.has(kind)) lit.set(kind, kinds[kind]());
  return lit.get(kind);
}
/** Lays out the cells ahead, so the first flame does not hold up a stop. */
export function prepareFire() {
  for (const kind of ["wrap", "aura", "blaze"] as const) fire(kind);
}

const hot = new Float32Array(area);
const shorter = new Float32Array(area);
const edge = new Float32Array(101);
const near = new Float32Array(101);
/** Draws the flames at a time in seconds, over the ring up to a percent. */
export function burn(
  kind: FireKind,
  time: number,
  { value = 100, strength = 1, tip = false },
) {
  const it = fire(kind);
  if (!it) return undefined;
  const { heat, turn, colors, pixels, reach, body } = it;
  for (let at = 0; at <= 100; at++) {
    // The flame is torn off just past the tip and before the start.
    const past = at > 90 ? (at - 100) / 2.4 : (value - at) / 0.7;
    edge[at] = value >= 100 || at <= value ? 1 : Math.exp(past);
    near[at] =
      tip && at <= value ? 1 / (1 + 0.55 * Math.exp((at - value) / 9)) : 1;
    // It grows from the start, or it would stand there like a wall.
    if (value < 100) near[at] *= 1 + 2.2 * Math.exp(-(at > 90 ? 0 : at) / 4.5);
  }
  for (const i of it.source) {
    hot[i] = heat[i] * edge[turn[i]];
    shorter[i] = near[turn[i]];
  }
  const flow = time * it.flow;
  pixels.fill(0);
  for (const i of it.reached) {
    const x = i % cells;
    const y = Math.floor(i / cells);
    const wild = clamp(
      2 *
        (0.62 * noise(x * 0.93, y * 0.63 + flow) +
          0.38 * noise(x * 1.725 + 40, y * 1.2 + flow * 1.6) -
          0.24),
    );
    // The higher a tongue rises, the more it sways.
    const sway = 1.67 * (noise(x * 0.75 + 90, y * 0.51 + flow * 0.8) - 0.5);
    const cool =
      (stride * cell) / (5.9 * strength * (reach[0] + reach[1] * wild) + 0.25);
    let best = 0;
    for (let k = 0; k < steps; k++) {
      // Even right at the tip, nothing further down can be hotter.
      if (1 - k * cool * 0.64 <= best) break;
      const j = i + k * stride * cells + Math.round(sway * k);
      if (j >= area) break;
      if (!heat[j]) continue;
      const left = hot[j] * (1 - k * cool * shorter[j]);
      if (left > best) best = left;
    }
    if (best > 0.02)
      pixels[i] =
        colors[Math.min(255, 255 * best * (body[0] + body[1] * wild)) | 0];
  }
  it.c.putImageData(it.data, 0, 0);
  // Never leave the heat of one ring for the next.
  for (const i of it.source) hot[i] = 0;
  return it.image;
}
