import type { Painter, Sprite } from "./gl.ts";

const cell = 256;
const names = [
  "glow",
  "core",
  "spark",
  "star",
  "scrap",
  "puff",
  "dot",
] as const;
export type Shape = (typeof names)[number];
type Pen = CanvasRenderingContext2D;

function halo(pen: Pen, radius: number, stops: readonly [number, number][]) {
  const light = pen.createRadialGradient(0, 0, 0, 0, 0, radius);
  for (const [at, alpha] of stops)
    light.addColorStop(at, `rgba(255,255,255,${alpha})`);
  pen.fillStyle = light;
  pen.fillRect(-cell / 2, -cell / 2, cell, cell);
}

const draw: Record<Shape, (pen: Pen) => void> = {
  // Soft light with no visible edge.
  glow: (pen) =>
    halo(pen, 122, [
      [0, 1],
      [0.12, 0.72],
      [0.3, 0.3],
      [0.6, 0.07],
      [1, 0],
    ]),
  core: (pen) =>
    halo(pen, 118, [
      [0, 1],
      [0.42, 0.96],
      [0.62, 0.38],
      [1, 0],
    ]),
  spark(pen) {
    pen.scale(1, 0.24);
    halo(pen, 120, [
      [0, 1],
      [0.2, 0.86],
      [0.55, 0.26],
      [1, 0],
    ]);
  },
  star(pen) {
    halo(pen, 46, [
      [0, 1],
      [0.4, 0.5],
      [1, 0],
    ]);
    for (const wide of [false, true]) {
      pen.save();
      pen.scale(wide ? 1 : 0.085, wide ? 0.085 : 1);
      halo(pen, 122, [
        [0, 1],
        [0.25, 0.7],
        [1, 0],
      ]);
      pen.restore();
    }
  },
  scrap(pen) {
    pen.fillStyle = "#fff";
    pen.fillRect(-88, -58, 176, 116);
  },
  puff(pen) {
    for (const [x, y, r] of [
      [0, 0, 96],
      [-42, 18, 62],
      [44, 14, 66],
      [12, -40, 60],
    ]) {
      pen.save();
      pen.translate(x, y);
      halo(pen, r, [
        [0, 0.5],
        [0.5, 0.32],
        [1, 0],
      ]);
      pen.restore();
    }
  },
  dot: (pen) => {
    pen.fillStyle = "#fff";
    pen.beginPath();
    pen.arc(0, 0, 104, 0, Math.PI * 2);
    pen.fill();
  },
};

export type Shapes = Record<Shape, Sprite>;
export function createShapes(painter: Painter): Shapes {
  const across = 4;
  const canvas = document.createElement("canvas");
  canvas.width = cell * across;
  canvas.height = cell * Math.ceil(names.length / across);
  const pen = canvas.getContext("2d");
  if (!pen) throw Error("sky shapes");
  for (const [i, name] of names.entries()) {
    const x = (i % across) * cell;
    const y = Math.floor(i / across) * cell;
    pen.save();
    pen.beginPath();
    pen.rect(x, y, cell, cell);
    pen.clip();
    pen.translate(x + cell / 2, y + cell / 2);
    draw[name](pen);
    pen.restore();
  }
  const sheet = painter.load(canvas, canvas.width, canvas.height);
  const at = (name: Shape) => {
    const i = names.indexOf(name);
    // Keep a texel inside the cell so mipmaps never pull in a neighbour.
    return painter.cell(
      sheet,
      (i % across) * cell + 2,
      Math.floor(i / across) * cell + 2,
      cell - 4,
      cell - 4,
    );
  };
  return {
    glow: at("glow"),
    core: at("core"),
    spark: at("spark"),
    star: at("star"),
    scrap: at("scrap"),
    puff: at("puff"),
    dot: at("dot"),
  };
}
