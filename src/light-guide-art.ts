import { accents, lashes, outlines, silhouette } from "./light-guide-lines.ts";

type Brush = CanvasRenderingContext2D;

function layer(name: string) {
  const surface = document.createElement("canvas");
  surface.className = name;
  surface.width = 960;
  surface.height = 540;
  return surface;
}

function rainbow(ctx: Brush) {
  const light = ctx.createLinearGradient(80, 87, 851, 488);
  const colors = [
    "#ff517b",
    "#ffae37",
    "#ffdd4d",
    "#5edf7d",
    "#22dcd8",
    "#38baff",
    "#a981ff",
    "#ff6ddf",
    "#ff517b",
    "#ffb54a",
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
      ctx.globalAlpha = 0.18;
      ctx.fill(fringe);
      stroke(ctx, long, 8, 0.24);
      stroke(ctx, long, 3, 0.67);
      stroke(ctx, short, 1.75, 0.35);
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
let plates: HTMLCanvasElement[] | undefined;
export function drawLightGuide(plate: HTMLDivElement) {
  if (plates) {
    plate.append(...plates);
    return;
  }

  const prism = layer("guide-prism");
  const white = layer("guide-core");
  const color = prism.getContext("2d");
  const core = white.getContext("2d");
  if (!color || !core) return;

  for (const ctx of [color, core]) {
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
  }
  const face = new Path2D(outlines);
  const strands = new Path2D(accents);
  const lashesPath = new Path2D(lashes);
  const figure = new Path2D(silhouette);

  color.fillStyle = "#08092888";
  color.fill(figure);
  color.strokeStyle = "#030729";
  stroke(color, face, 13, 0.37);
  stroke(color, strands, 6, 0.42);
  color.fillStyle = color.strokeStyle = rainbow(color);
  core.fillStyle = core.strokeStyle = "#fff";
  beams(color, core, figure);
  stroke(color, face, 34, 0.08);
  stroke(color, face, 19, 0.19);
  stroke(color, face, 11, 0.36);
  stroke(color, face, 6.75, 0.87);
  stroke(color, strands, 8, 0.33);
  stroke(color, strands, 4.5, 0.86);
  stroke(color, lashesPath, 5.5, 0.95);
  color.fill(lashesPath);
  stroke(core, face, 2.15, 0.83);
  stroke(core, strands, 1.1, 0.71);
  etched(core, face, 6.2, 4.15);
  etched(core, strands, 5.8, 2.7);
  core.fill(lashesPath);
  reflections(color, core);

  plates = [prism, white];
  plate.append(...plates);
}
