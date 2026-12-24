// Games to go, under the name of the stage and in the same letters. Its figures
// are drawn here and have nothing in common with the foil of the medals.
import { climbGames } from "../engine/climb.ts";
import type { Painter, Sprite } from "./gl.ts";
import { backOut, decay, mix, span } from "./motion.ts";
import type { World } from "./world.ts";

type Pen = CanvasRenderingContext2D;
const font = (cap: number) => `900 ${cap / 0.72}px "Melslot Sign"`;
const ice = [
  [0, "#ffffff"],
  [0.5, "#d3f6ff"],
  [0.53, "#6bd6ff"],
  [1, "#1a7bea"],
] as const;
/** Outlines from the outside in, in stage units. */
const edges = [
  [6.4, "#05204f"],
  [3, "#ffffff"],
] as const;
/** Height of the capitals and the room between two letters. */
const label = { cap: 34, space: 5 };
const figure = { cap: 58, space: 7 };
const bonus = { cap: 48, space: 7 };
const scale = 2;
const cell = { width: 460, height: 124 };
/** The line inside its cell: its left end, its foot and the first figure. */
const line = { x: 14, y: 88, figures: 166 };
const place = { x: 20, y: 74 };
/** Seconds after a change until nothing else is likely to begin. */
const quiet = 0.8;

/** Writes every outline first, so that no letter covers its neighbour. */
function write(
  pen: Pen,
  text: string,
  x: number,
  { cap, space }: { cap: number; space: number },
) {
  pen.font = font(cap);
  pen.lineJoin = "round";
  const letters = Array.from(text, (letter) => {
    const own = { letter, x };
    x += pen.measureText(letter).width + space;
    return own;
  });
  const each = (run: (letter: string) => void) => {
    for (const { letter, x: left } of letters) {
      pen.save();
      pen.transform(1, 0, -0.16, 1, left, line.y);
      run(letter);
      pen.restore();
    }
  };
  for (const [width, colour] of edges) {
    pen.strokeStyle = colour;
    pen.lineWidth = width * 2;
    each((letter) => pen.strokeText(letter, 0, 0));
  }
  const fill = pen.createLinearGradient(0, -cap, 0, 0);
  for (const [at, colour] of ice) fill.addColorStop(at, colour);
  pen.fillStyle = fill;
  each((letter) => pen.fillText(letter, 0, 0));
}

/** One row stands still, the other jumps with every game. */
function createSheet(painter: Painter) {
  const canvas = document.createElement("canvas");
  canvas.width = cell.width * scale;
  canvas.height = cell.height * scale * 2;
  const pen = canvas.getContext("2d");
  if (!pen) throw Error("sky count");
  const sheet = painter.load(canvas, canvas.width, canvas.height);
  const row = (i: number): Sprite =>
    painter.cell(
      sheet,
      0,
      (i * canvas.height) / 2,
      canvas.width,
      canvas.height / 2,
    );
  return {
    frame: row(0),
    figures: row(1),
    /** Returns the middle of the figures. */
    paint(left: number, extra: boolean) {
      const text = String(left);
      pen.setTransform(scale, 0, 0, scale, 0, 0);
      pen.clearRect(0, 0, cell.width, cell.height * 2);
      pen.font = font(figure.cap);
      const wide =
        (pen.measureText("0").width + figure.space) * (extra ? 0 : text.length);
      if (!extra) {
        write(pen, "LAST", line.x, label);
        write(pen, "G", line.figures + wide + 3, label);
      }
      pen.translate(0, cell.height);
      if (extra) write(pen, "EXTRA", line.x, bonus);
      else write(pen, text, line.figures, figure);
      painter.update(sheet, canvas);
      return extra ? { x: 120, y: 64 } : { x: line.figures + wide / 2, y: 60 };
    },
  };
}

export function createCount({ painter }: Pick<World, "painter">) {
  let sheet = createSheet(painter);
  let spare = createSheet(painter);
  /** What the spare sheet already shows. */
  let early: { text: string; middle: { x: number; y: number } } | undefined;
  let shown = "";
  let middle = { x: 0, y: 0 };
  let since = 0;
  let changed = -9;
  let ready = false;
  void document.fonts.load(font(60), "LASTGEXTRA0123456789").finally(() => {
    ready = true;
    if (painter.lost) return;
    // A flight opens with this number, and its first picture has enough to do.
    const drawn = spare.paint(climbGames, false);
    early = { text: String(climbGames), middle: drawn };
  });
  return (
    { left, extra }: { left: number; extra: boolean },
    { time, alpha, pulse }: { time: number; alpha: number; pulse: number },
  ) => {
    if (!ready || painter.lost) return;
    const text = extra ? "EXTRA" : String(left);
    if (text !== shown) {
      if (shown) changed = time;
      shown = text;
      since = time;
      middle = early?.text === text ? early.middle : spare.paint(left, extra);
      early = undefined;
      [sheet, spare] = [spare, sheet];
    } else if (!early && !extra && time > since + quiet) {
      // The next lever has enough to do without drawing its figures.
      early = {
        text: left ? String(left - 1) : "EXTRA",
        middle: spare.paint(left - 1, !left),
      };
    }
    painter.draw(sheet.frame, {
      x: place.x + cell.width / 2,
      y: place.y + cell.height / 2,
      width: cell.width,
      height: cell.height,
      alpha,
    });
    const late = extra || left <= 3 ? pulse : 0;
    const lit = 1 + decay(time - changed, 0.12) * 1.2 + late * 0.3;
    const grow =
      mix(1.5, 1, backOut(span(time, changed, 0.18), 2)) + late * 0.06;
    painter.draw(sheet.figures, {
      x: place.x + middle.x,
      y: place.y + middle.y,
      ax: middle.x / cell.width,
      ay: middle.y / cell.height,
      width: cell.width * grow,
      height: cell.height * grow,
      alpha,
      tint: [lit, lit, lit],
    });
  };
}
