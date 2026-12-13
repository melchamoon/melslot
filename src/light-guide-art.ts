import { drawBurst, glints } from "./light-guide-burst.ts";
import type { GuideTone } from "./guide-timing.ts";
import {
  accents,
  expression,
  lashes,
  outlines,
  silhouette,
} from "./light-guide-lines.ts";

type Brush = CanvasRenderingContext2D;

function layer(name: string) {
  const surface = document.createElement("canvas");
  surface.className = name;
  surface.width = 960;
  surface.height = 540;
  return surface;
}

const palette = {
  silver: ["#8faed8", "#e5f3ff", "#fff", "#b5d4f8", "#fff", "#98b9f1"],
  cyan: ["#087fff", "#3dfaff", "#efffff", "#32dfff", "#008fff", "#80fffc"],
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

function beams(color: Brush, core: Brush, figure: Path2D) {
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
      ctx.setLineDash([0.1, 6.5]);
      stroke(ctx, short, 1.45, 0.52);
    }
    ctx.restore();
  }
}

function reflections(color: Brush, core: Brush) {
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
  core.globalAlpha = 1;
  core.fill(flashes);
}

// The etched plates never change. Rasterize once, then let the compositor
// move the colored light without repainting the paths over a playing video.
function engraving(tone: GuideTone) {
  const prism = layer("guide-prism");
  const white = layer("guide-core");
  const color = prism.getContext("2d");
  const core = white.getContext("2d");
  if (!color || !core) return [];

  for (const ctx of [color, core]) {
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
  }
  const outline = new Path2D(outlines);
  const face = new Path2D(expression);
  const strands = new Path2D(accents);
  const lashesPath = new Path2D(lashes);
  const figure = new Path2D(silhouette);

  color.fillStyle = "#08091bbe";
  color.fill(figure);
  color.strokeStyle = "#070522";
  stroke(color, outline, 10, 0.42);
  stroke(color, face, 8.3, 0.63);
  stroke(color, strands, 4.7, 0.42);
  color.fillStyle = color.strokeStyle = edgeColor(color, tone);
  core.fillStyle = core.strokeStyle = "#fff";
  beams(color, core, figure);

  // In 960px artwork the flat white core is ~0.6 to 0.8 CSS pixels on
  // a phone. The two thin coloured grooves carry it at lower resolutions.
  stroke(color, outline, 28, 0.085);
  stroke(color, outline, 17, 0.23);
  stroke(color, outline, 11.5, 0.57);
  color.strokeStyle = "#150a30";
  stroke(color, outline, 8.7, 0.87);
  color.strokeStyle = color.fillStyle;
  stroke(color, outline, 5.75, 1);
  stroke(color, strands, 7.4, 0.36);
  stroke(color, strands, 3.35, 1);
  stroke(core, outline, 3.8, 0.21);
  stroke(core, outline, 1.9, 1);
  stroke(core, strands, 1.24, 0.88);
  etched(core, outline, 6.5, 2.75);
  etched(core, strands, 6.2, 1.85);

  // Unbroken lines leave the iris, wink and smile legible even in the
  // brightest reflection. Lashes and the small pupil retain a solid fill.
  stroke(color, face, 10.2, 0.17);
  stroke(color, face, 4.6, 0.98);
  stroke(color, lashesPath, 3.6, 0.95);
  color.fill(lashesPath);
  stroke(core, face, 1.75, 1);
  core.fill(lashesPath);
  reflections(color, core);
  return [prism, white];
}

// Sweep a narrow reflection over only the etched linework. Its mask moves
// independently of the face; do not clear and redraw curves on every frame.
function reflection() {
  const surface = layer("guide-current");
  const ctx = surface.getContext("2d");
  if (ctx) {
    ctx.strokeStyle = "#fff";
    ctx.lineCap = ctx.lineJoin = "round";
    const outline = new Path2D(outlines);
    stroke(ctx, outline, 9, 0.28);
    stroke(ctx, outline, 4.2, 1);
    stroke(ctx, new Path2D(accents), 3, 0.86);
  }
  return surface;
}

let current: HTMLCanvasElement | undefined;
let plates: HTMLCanvasElement[] | undefined;
let cachedTone: GuideTone | undefined;
let burst: HTMLCanvasElement | undefined;
let stars: HTMLElement[] | undefined;
export function drawLightGuide(
  plate: HTMLDivElement,
  light: boolean,
  tone: GuideTone,
) {
  if (!plates || cachedTone !== tone) {
    cachedTone = tone;
    plates = engraving(tone);
    burst = undefined;
  }
  if (light) {
    plate.toggleAttribute("data-light", true);
    plate.append(...plates);
    return;
  }
  if (!burst) {
    burst = layer("guide-burst");
    const ctx = burst.getContext("2d");
    if (ctx) drawBurst(ctx, tone !== "rainbow");
  }
  stars ??= glints();
  current ??= reflection();
  plate.append(burst, ...plates, current, ...stars);
}
