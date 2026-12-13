import { drawBurst, glints } from "./light-guide-burst.ts";
import { accents, lashes, outlines, silhouette } from "./light-guide-lines.ts";

type Brush = CanvasRenderingContext2D;

function layer(name: string) {
  const surface = document.createElement("canvas");
  surface.className = name;
  surface.width = 960;
  surface.height = 540;
  return surface;
}

function edgeColor(ctx: Brush, session: boolean) {
  const light = ctx.createLinearGradient(80, 87, 851, 488);
  const colors = session
    ? ["#087fff", "#3dfaff", "#efffff", "#32dfff", "#008fff", "#80fffc"]
    : [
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
      ];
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
      stroke(ctx, long, 14, 0.34);
      stroke(ctx, long, 4, 0.9);
      stroke(ctx, short, 2.5, 0.53);
    } else {
      etched(ctx, long, 6.5, 3.0);
      ctx.setLineDash([0.1, 6.5]);
      stroke(ctx, short, 1.85, 0.52);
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
function engraving(session: boolean) {
  const prism = layer("guide-prism");
  const white = layer("guide-core");
  const color = prism.getContext("2d");
  const core = white.getContext("2d");
  if (!color || !core) return [];

  for (const ctx of [color, core]) {
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
  }
  const face = new Path2D(outlines);
  const strands = new Path2D(accents);
  const lashesPath = new Path2D(lashes);
  const figure = new Path2D(silhouette);

  color.fillStyle = "#080928a8";
  color.fill(figure);
  color.strokeStyle = "#030729";
  stroke(color, face, 13, 0.37);
  stroke(color, strands, 6, 0.42);
  color.fillStyle = color.strokeStyle = edgeColor(color, session);
  core.fillStyle = core.strokeStyle = "#fff";
  beams(color, core, figure);
  // Cut a narrow separation into the halo to retain a double neon rim.
  stroke(color, face, 45, 0.1);
  stroke(color, face, 28, 0.21);
  stroke(color, face, 18.75, 0.51);
  color.strokeStyle = "#160a34";
  stroke(color, face, 14.75, 0.75);
  color.strokeStyle = color.fillStyle;
  stroke(color, face, 9.7, 0.96);
  stroke(color, strands, 12, 0.47);
  stroke(color, strands, 5.7, 1);
  stroke(color, lashesPath, 7.8, 1);
  color.fill(lashesPath);
  stroke(core, face, 6.5, 0.19);
  stroke(core, face, 3.1, 1);
  stroke(core, strands, 1.9, 0.9);
  etched(core, face, 6.85, 5.1);
  etched(core, strands, 6.2, 3.2);
  core.fill(lashesPath);
  reflections(color, core);
  return [prism, white];
}

let plates: HTMLCanvasElement[] | undefined;
let blue = false;
let burst: HTMLCanvasElement | undefined;
let stars: HTMLElement[] | undefined;
export function drawLightGuide(
  plate: HTMLDivElement,
  light: boolean,
  session: boolean,
) {
  if (!plates || blue !== session) {
    blue = session;
    plates = engraving(session);
    burst = undefined;
  }
  if (light) {
    plate.append(...plates);
    return;
  }
  if (!burst) {
    burst = layer("guide-burst");
    const ctx = burst.getContext("2d");
    if (ctx) drawBurst(ctx, session);
  }
  stars ??= glints();
  plate.append(burst, ...plates, ...stars);
}
