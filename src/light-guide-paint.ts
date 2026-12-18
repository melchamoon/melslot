import type { GuideTone } from "./guide-timing.ts";
import { ink, silhouette } from "./light-guide-lines.ts";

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

// The trace describes both edges of each stroke. Fill it to retain the
// tapered ends, solid lashes and open highlights on the very first frame.
let portrait: Path2D | undefined;
function lineArt(ctx: Brush, paint: string | CanvasGradient, width: number) {
  const lines = (portrait ??= new Path2D(ink));
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.fillStyle = ctx.strokeStyle = paint;
  ctx.globalAlpha = 1;
  ctx.fill(lines, "evenodd");
  stroke(ctx, lines, width, 1);
}
const colorWidth = 3.2;
const coreWidth = 0.55;
export function firstLight(color: Brush, core: Brush | null, tone: GuideTone) {
  lineArt(color, edgeColor(color, tone), colorWidth);
  if (core) lineArt(core, "#fff", coreWidth);
}

// The same first light, split so the lever only copies and tints pixels.
// Firefox rasterizes each path at once, which stalled the lever there.
export function whiteLines(ctx: Brush, core: boolean) {
  lineArt(ctx, "#fff", core ? coreWidth : colorWidth);
}
export function tint(ctx: Brush, tone: GuideTone) {
  ctx.save();
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = edgeColor(ctx, tone);
  ctx.fillRect(0, 0, guideWidth, guideHeight);
  ctx.restore();
}

// Accumulate light from the actual lines before tinting the mask. A wide
// pen feeds the faint spill, a narrow one keeps nearby strands distinct.
function* bloom(color: Brush, tone: GuideTone) {
  const lines = (portrait ??= new Path2D(ink));
  color.save();
  // Only the shadows land on the plate, avoiding hard steps at each width.
  color.translate(-2 * guideWidth, 0);
  color.shadowOffsetX = 2 * guideWidth;
  color.shadowColor = "#fff";
  color.strokeStyle = "#fff";
  color.shadowBlur = 54;
  stroke(color, lines, 12, 0.29);
  yield;
  color.shadowBlur = 19;
  stroke(color, lines, 5, 0.52);
  yield;
  color.shadowBlur = 7;
  stroke(color, lines, 3, 0.95);
  color.restore();
  color.save();
  color.globalCompositeOperation = "source-in";
  color.fillStyle = edgeColor(color, tone);
  color.fillRect(0, 0, guideWidth, guideHeight);
  color.restore();
}

// Anchor peaks to the traced fringe, hair ties, collar and stick grip.
// Keep them on the white plate so the prism can change hue underneath.
function highlights(core: Brush) {
  core.save();
  core.globalAlpha = 1;
  for (const [x, y, radius] of [
    [326, 117, 14],
    [372, 41, 19],
    [476, 180, 13],
    [563, 47, 16],
    [592, 104, 14],
    [370, 280, 10],
    [532, 282, 11],
    [365, 377, 18],
    [530, 359, 16],
    [233, 431, 14],
    [677, 415, 12],
    [784, 343, 17],
  ]) {
    const light = core.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, "#fff");
    light.addColorStop(0.15, "#ffffffb0");
    light.addColorStop(0.45, "#ffffff33");
    light.addColorStop(1, "#ffffff00");
    core.fillStyle = light;
    core.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  core.restore();
}

export function* engrave(color: Brush, core: Brush | null, tone: GuideTone) {
  const figure = new Path2D(silhouette);
  color.lineCap = color.lineJoin = "round";
  color.fillStyle = color.strokeStyle = edgeColor(color, tone);
  if (core) {
    core.lineCap = core.lineJoin = "round";
    core.fillStyle = core.strokeStyle = "#fff";
  }
  yield* bloom(color, tone);
  yield;
  color.save();
  color.globalCompositeOperation = "destination-over";
  yield* beams(color, core, figure);
  color.restore();
  firstLight(color, core, tone);
  yield;
  if (core) {
    etched(core, figure, 6.5, 2.75);
    highlights(core);
  }
  reflections(color, core);
}

export function reflection(ctx: Brush) {
  ctx.fillStyle = ctx.strokeStyle = "#fff";
  ctx.lineCap = ctx.lineJoin = "round";
  const lines = (portrait ??= new Path2D(ink));
  ctx.fill(lines, "evenodd");
  stroke(ctx, lines, 1.8, 0.9);
  stroke(ctx, new Path2D(silhouette), 7, 0.28);
}
