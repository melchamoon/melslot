import { calm, stillMs, type PassingCard } from "./title-card.ts";
import { fullTurn, scatter } from "./titles/math.ts";
import "./styles/memo-title.css";

type Brush = CanvasRenderingContext2D;
const width = 1500;
const height = 330;
const movingMs = 2000;

function sheet(wide: number) {
  const canvas = document.createElement("canvas");
  canvas.width = wide;
  canvas.height = height;
  return { canvas, brush: canvas.getContext("2d") };
}
function ramp(
  gradient: CanvasGradient,
  stops: readonly (readonly [number, string])[],
) {
  for (const [at, color] of stops) gradient.addColorStop(at, color);
  return gradient;
}

/** Ruled paper, a little yellow at the bottom and worn along both folds. */
function paper(brush: Brush) {
  brush.fillStyle = "#fffaea";
  brush.fillRect(0, 0, width, height);
  brush.fillStyle = ramp(brush.createLinearGradient(0, 0, 0, height), [
    [0, "#fff0c800"],
    [1, "#d2aa6e47"],
  ]);
  brush.fillRect(0, 0, width, height);
  brush.fillStyle = "#5a8cbe57";
  for (let y = 46; y < height; y += 44) brush.fillRect(0, y - 1, width, 2);
  for (let i = 0; i < 2600; i++) {
    const chance = (k: number) => scatter(4, i, k);
    brush.globalAlpha = 0.07 * chance(1);
    brush.fillStyle = chance(2) < 0.5 ? "#7a5a2a" : "#fff";
    const size = 1 + 2.5 * chance(3);
    brush.fillRect(chance(4) * width, chance(5) * height, size, size);
  }
  brush.globalAlpha = 1;
  const worn = 46;
  for (const x of [width / 3, (width * 2) / 3]) {
    brush.fillStyle = ramp(
      brush.createLinearGradient(x - worn, 0, x + worn, 0),
      [
        [0, "#78542800"],
        [0.49, "#78542842"],
        [0.51, "#ffffff8c"],
        [1, "#ffffff00"],
      ],
    );
    brush.fillRect(x - worn, 0, 2 * worn, height);
  }
}
/** The words in red pencil: the grain of the paper shows through. */
function pencil() {
  const { canvas, brush } = sheet(width);
  if (!brush) return canvas;
  brush.fillStyle = "#cf2f1c";
  brush.font = '400 194px RocknRoll, "Melslot Sans", sans-serif';
  brush.textAlign = "center";
  brush.textBaseline = "middle";
  const hand = [
    [4, 0.03],
    [-5, -0.025],
    [6, 0.04],
    [-3, -0.03],
    [4, 0.02],
    [-5, -0.03],
  ];
  Array.from("秘密の特訓場", (letter, i) => {
    const [drop, tilt] = hand[i];
    brush.save();
    brush.translate(width / 2 + (i - 2.5) * 214, height / 2 + drop);
    brush.rotate(tilt);
    brush.fillText(letter, 0, 0);
    brush.restore();
  });
  brush.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 620; i++) {
    const chance = (k: number) => scatter(6, i, k);
    brush.globalAlpha = 0.1 + 0.25 * chance(1);
    brush.lineWidth = 1 + 1.4 * chance(2);
    const [x, y] = [chance(3) * width, chance(4) * height];
    brush.beginPath();
    brush.moveTo(x, y);
    brush.lineTo(x + 34, y - 46);
    brush.stroke();
  }
  return canvas;
}
/** A key, a pair of sticks and a pick in the corners. */
function doodles(brush: Brush) {
  brush.strokeStyle = "#46506ebf";
  brush.lineWidth = 4;
  brush.lineCap = "round";
  const draw = (x: number, y: number, tilt: number, path: () => void) => {
    brush.save();
    brush.translate(x, y);
    brush.rotate(tilt);
    brush.beginPath();
    path();
    brush.stroke();
    brush.restore();
  };
  const line = (x0: number, y0: number, x1: number, y1: number) => {
    brush.moveTo(x0, y0);
    brush.lineTo(x1, y1);
  };
  draw(56, 268, -0.3, () => {
    brush.arc(0, 0, 13, 0, fullTurn);
    line(13, 0, 58, 0);
    line(46, 0, 46, 12);
    line(56, 0, 56, 12);
  });
  draw(width - 74, 56, 0, () => {
    line(-26, 26, 24, -24);
    line(26, 26, -24, -24);
    for (const x of [26, -26]) {
      brush.moveTo(x + 4, -26);
      brush.arc(x, -26, 4, 0, fullTurn);
    }
  });
  draw(width - 50, 276, 0, () => {
    brush.moveTo(-18, -16);
    brush.quadraticCurveTo(0, -24, 18, -16);
    brush.quadraticCurveTo(14, 8, 0, 20);
    brush.quadraticCurveTo(-14, 8, -18, -16);
  });
}

/** The note as three leaves. The middle one reaches under both folds. */
function fold() {
  const { canvas: note, brush } = sheet(width);
  if (brush) {
    paper(brush);
    brush.drawImage(pencil(), 0, 0);
    doodles(brush);
  }
  const under = 4;
  const third = width / 3;
  return [
    [0, third],
    [third - under, third + 2 * under],
    [2 * third, third],
  ].map(([left, wide]) => {
    const { canvas, brush: copy } = sheet(wide);
    copy?.drawImage(note, -left, 0);
    const leaf = document.createElement("i");
    leaf.append(canvas);
    return leaf;
  });
}
let leaves: HTMLElement[] | undefined;
/** Writes the note in advance. Its typeface has to be there. */
export function prepareMemo() {
  setTimeout(() => {
    leaves ??= fold();
  });
}

/** A note folded in three opens leaf by leaf over the training room. */
export function memoTitle(): PassingCard {
  const card = document.createElement("div");
  card.className = "title-card memo-title";
  card.setAttribute("aria-hidden", "true"); // Already announced by the HUD.
  const note = document.createElement("div");
  note.append(...(leaves ??= fold()));
  card.append(note);
  const still = calm();
  const ms = still ? stillMs : movingMs;
  card.toggleAttribute("data-still", still);
  card.style.setProperty("--title-ms", ms + "ms");
  return { card, ms };
}
