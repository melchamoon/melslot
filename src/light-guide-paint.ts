import type { GuideTone } from "./guide-timing.ts";
import {
  accents,
  expression,
  lashes,
  outlines,
  silhouette,
} from "./light-guide-lines.ts";

export const guideWidth = 960;
export const guideHeight = 540;
type Brush = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

const palette = {
  silver: ["#8faed8", "#e5f3ff", "#fff", "#b5d4f8", "#fff", "#98b9f1"],
  white: ["#c9c9c9", "#f2f2f2", "#fff", "#e2e2e2", "#fff", "#d4d4d4"],
  cyan: ["#087fff", "#3dfaff", "#efffff", "#32dfff", "#008fff", "#80fffc"],
  blue: ["#1f3dff", "#5b8cff", "#eef3ff", "#4f73ff", "#1a33e0", "#8fb0ff"],
  yellow: ["#ffb400", "#ffe14a", "#fffbe6", "#ffd22e", "#f29d00", "#fff08a"],
  green: ["#00b84a", "#4dff8a", "#efffef", "#2fe874", "#009c3c", "#9dffbe"],
  red: ["#ff1238", "#ff6a5c", "#fff0ee", "#ff3d4f", "#d6001f", "#ff9a8c"],
  rainbow: [
    "#fc0a53",
    "#ff8a00",
    "#ffcf00",
    "#16e35d",
    "#00ddd8",
    "#149dff",
    "#a052ff",
    "#fe26cc",
    "#fc0a53",
    "#ffa215",
  ],
};
function edgeColor(ctx: Brush, tone: GuideTone) {
  const light = ctx.createLinearGradient(80, 87, 851, 488);
  const colors = palette[tone];
  colors.forEach((color, i) =>
    light.addColorStop(i / (colors.length - 1), color),
  );
  return light;
}

function stroke(ctx: Brush, path: Path2D, width: number, opacity: number) {
  ctx.globalAlpha = opacity;
  ctx.lineWidth = width;
  ctx.stroke(path);
}

// Small specular points stand out against the wider, softer fringe.
function etched(ctx: Brush, path: Path2D, gap: number, size: number) {
  ctx.setLineDash([0.1, gap]);
  stroke(ctx, path, size, 0.94);
  ctx.setLineDash([]);
}

function* beams(color: Brush, core: Brush | null, figure: Path2D) {
  const cuts = new Path2D();
  cuts.rect(0, 0, 960, 540);
  cuts.addPath(figure);
  const long = new Path2D();
  const short = new Path2D();
  const fringe = new Path2D();
  for (let i = 0; i < 128; i++) {
    const a = ((i + Math.sin(i) * 0.22) * Math.PI) / 64;
    const x = Math.cos(a);
    const y = Math.sin(a);
    const inner = 162 + 153 * (0.5 + 0.5 * Math.sin(i * 5.2));
    const ray = i % 4 === 0 ? long : short;
    ray.moveTo(447 + x * inner, 261 + y * inner);
    ray.lineTo(447 + x * 660, 261 + y * 660);
    if (i % 4 === 0) {
      fringe.moveTo(447 + x * inner, 261 + y * inner);
      fringe.lineTo(447 + x * 636 - y * 12, 261 + y * 636 + x * 12);
      fringe.lineTo(447 + x * 636 + y * 12, 261 + y * 636 - x * 12);
      fringe.closePath();
    }
  }
  for (const ctx of [color, core]) {
    if (!ctx) continue;
    ctx.save();
    ctx.clip(cuts, "evenodd");
    if (ctx === color) {
      ctx.globalAlpha = 0.38;
      ctx.fill(fringe);
      stroke(ctx, long, 8.5, 0.28);
      stroke(ctx, long, 2.7, 0.85);
      stroke(ctx, short, 1.5, 0.5);
    } else {
      etched(ctx, long, 6.5, 2.2);
      yield;
      ctx.setLineDash([0.1, 6.5]);
      stroke(ctx, short, 1.45, 0.52);
    }
    ctx.restore();
    yield;
  }
}

function reflections(color: Brush, core: Brush | null) {
  const lights = [
    [131, 154, 32],
    [97, 179, 10],
    [273, 117, 16],
    [367, 48, 15],
    [648, 57, 18],
    [744, 135, 24],
    [842, 307, 35],
    [878, 336, 11],
    [69, 430, 17],
    [779, 409, 13],
    [359, 422, 12],
    [520, 364, 11],
    [942, 105, 13],
    [121, 262, 9],
    [584, 105, 9],
  ];
  const flashes = new Path2D();
  for (const [x, y, r] of lights) {
    const d = r / 7;
    flashes.moveTo(x, y - r);
    flashes.quadraticCurveTo(x + d * 0.37, y - d, x + r * 0.83, y);
    flashes.quadraticCurveTo(x + d * 0.4, y + d, x, y + r);
    flashes.quadraticCurveTo(x - d * 0.4, y + d, x - r * 0.83, y);
    flashes.quadraticCurveTo(x - d * 0.37, y - d, x, y - r);
    flashes.closePath();
  }
  stroke(color, flashes, 13, 0.2);
  stroke(color, flashes, 5, 0.65);
  if (!core) return;
  core.globalAlpha = 1;
  core.fill(flashes);
}

// Render the actual engraving at the lever, including the eyes and the
// 1.75px line of the jaw. Only the halo and etched facets need a second pass.
export function firstLight(color: Brush, core: Brush | null, tone: GuideTone) {
  const outline = new Path2D(outlines);
  const face = new Path2D(expression);
  const strands = new Path2D(accents);
  color.strokeStyle = edgeColor(color, tone);
  for (const ctx of [color, core]) {
    if (!ctx) continue;
    ctx.lineCap = ctx.lineJoin = "round";
    if (ctx === core) ctx.strokeStyle = "#fff";
    ctx.fillStyle = ctx.strokeStyle;
    stroke(ctx, outline, ctx === core ? 1.9 : 5.75, 1);
    stroke(ctx, strands, ctx === core ? 1.24 : 3.35, 0.88);
    stroke(ctx, face, ctx === core ? 1.75 : 4.6, 1);
    ctx.fill(new Path2D(lashes));
  }
}

// Each yield is also a safe boundary for the non-worker fallback. The
// completed layers replace the first pass together, without a blank frame.
export function* engrave(color: Brush, core: Brush | null, tone: GuideTone) {
  for (const ctx of [color, core]) {
    if (!ctx) continue;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
  }
  const outline = new Path2D(outlines);
  const face = new Path2D(expression);
  const strands = new Path2D(accents);
  const lashesPath = new Path2D(lashes);
  const figure = new Path2D(silhouette);

  color.strokeStyle = "#070522";
  stroke(color, outline, 10, 0.42);
  stroke(color, face, 8.3, 0.63);
  stroke(color, strands, 4.7, 0.42);
  color.fillStyle = color.strokeStyle = edgeColor(color, tone);
  if (core) core.fillStyle = core.strokeStyle = "#fff";
  yield;
  yield* beams(color, core, figure);

  // In 960px artwork the flat white core is ~0.6 to 0.8 CSS pixels on
  // a phone. The two thin coloured grooves carry it at lower resolutions.
  stroke(color, outline, 28, 0.085);
  yield;
  stroke(color, outline, 17, 0.23);
  stroke(color, outline, 11.5, 0.57);
  yield;
  color.strokeStyle = "#150a30";
  stroke(color, outline, 8.7, 0.87);
  color.strokeStyle = color.fillStyle;
  stroke(color, outline, 5.75, 1);
  yield;
  stroke(color, strands, 7.4, 0.36);
  stroke(color, strands, 3.35, 1);
  if (core) {
    yield;
    stroke(core, outline, 3.8, 0.21);
    stroke(core, outline, 1.9, 1);
    stroke(core, strands, 1.24, 0.88);
    yield;
    etched(core, outline, 6.5, 2.75);
    yield;
    etched(core, strands, 6.2, 1.85);
  }
  yield;

  // Unbroken lines leave the iris, wink and smile legible even in the
  // brightest reflection. Lashes and the small pupil retain a solid fill.
  stroke(color, face, 10.2, 0.17);
  stroke(color, face, 4.6, 0.98);
  stroke(color, lashesPath, 3.6, 0.95);
  color.fill(lashesPath);
  if (core) {
    stroke(core, face, 1.75, 1);
    core.fill(lashesPath);
  }
  reflections(color, core);
}

export function reflection(ctx: Brush) {
  ctx.strokeStyle = "#fff";
  ctx.lineCap = ctx.lineJoin = "round";
  const outline = new Path2D(outlines);
  stroke(ctx, outline, 9, 0.28);
  stroke(ctx, outline, 4.2, 1);
  stroke(ctx, new Path2D(accents), 3, 0.86);
}
