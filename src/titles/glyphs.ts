import { cell, em, glyphField, type Field } from "./field.ts";
import FieldWorker from "./field-worker.ts?worker&inline";
import { fullTurn } from "./math.ts";
import type { Face, Scene } from "./stage.ts";

/** The size of a glyph's ink in em. `middle` is its height over the baseline. */
export type Ink = { width: number; height: number; middle: number };
export type GlyphShape = Ink & Field;
export const capHeight = 0.76;

const fonts: Record<Exclude<Face, "shape">, string> = {
  dela: `400 ${em}px Dela`,
  rocknroll: `400 ${em}px RocknRoll`,
  serif: `900 ${em}px "Melslot Serif"`,
  sans: `900 ${em}px "Melslot Sans"`,
  medium: `500 ${em}px "Melslot Sans"`,
};
/** Each file holds one face, so any letter loads all of them. */
export const loadFonts = () =>
  Promise.all(
    Object.values(fonts).map((font) =>
      document.fonts.load(font, "一").catch(() => []),
    ),
  );

// One canvas serves every glyph.
const pen = document
  .createElement("canvas")
  .getContext("2d", { willReadFrequently: true });
function sheet(size: number, font: string) {
  if (!pen) return undefined;
  // Setting the size also clears the canvas and its state.
  pen.canvas.width = pen.canvas.height = size;
  pen.font = font + ", sans-serif";
  return pen;
}

// Alpha is the high byte of a pixel. This one is half covered.
const half = 0x80000000;
// WebKit reports the full width of ！ as its bounds. Measure the painted pixels
// instead, so the type is set the same in every browser.
function bounds(font: string, character: string) {
  const size = em * 2;
  const ctx = sheet(size, font);
  if (!ctx) return undefined;
  const [x, y] = [em / 2, em * 1.4];
  ctx.fillText(character, x, y);
  const pixels = new Uint32Array(
    ctx.getImageData(0, 0, size, size).data.buffer,
  );
  let [left, right, top, bottom] = [size, 0, size, 0];
  for (let row = 0; row < size; row++) {
    const start = row * size;
    let first = 0;
    while (first < size && pixels[start + first] < half) first++;
    if (first === size) continue;
    let end = size;
    while (pixels[start + end - 1] < half) end--;
    left = Math.min(left, first);
    right = Math.max(right, end);
    top = Math.min(top, row);
    bottom = row + 1;
  }
  if (left >= right) return undefined;
  return {
    width: right - left,
    height: bottom - top,
    x: (left + right) / 2 - x,
    y: (top + bottom) / 2 - y,
  };
}

const pixelsOf = (ctx: CanvasRenderingContext2D) =>
  ctx.getImageData(0, 0, cell, cell).data;
// The ink goes to the middle of its cell.
function write(font: string, character: string) {
  const box = bounds(font, character);
  const ctx = sheet(cell, font);
  if (!box || !ctx) return undefined;
  ctx.fillText(character, cell / 2 - box.x, cell / 2 - box.y);
  const ink: Ink = {
    width: box.width / em,
    height: box.height / em,
    middle: -box.y / em,
  };
  return { pixels: pixelsOf(ctx), ink };
}
// A shape turns about the middle of its circle, one em across.
function draw(character: string) {
  const ctx = sheet(cell, "1em serif");
  if (!ctx) return undefined;
  const points = 5;
  ctx.translate(cell / 2, cell / 2);
  ctx.beginPath();
  if (character === "★")
    for (let i = 0; i < points * 2; i++) {
      const angle = (i / points - 0.5) * Math.PI;
      const radius = (i % 2 ? 0.225 : 0.5) * em;
      ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
    }
  else ctx.arc(0, 0, em / 2, 0, fullTurn);
  ctx.fill();
  const ink: Ink = { width: 1, height: 1, middle: capHeight / 2 };
  return { pixels: pixelsOf(ctx), ink };
}

// Restrictive script policies can refuse the worker. The field then blocks a
// single task instead.
function fieldMaker() {
  let worker: Worker | undefined;
  try {
    worker = new FieldWorker();
  } catch {
    worker = undefined;
  }
  const make = (...glyph: Parameters<typeof glyphField>) =>
    new Promise<Field>((resolve) => {
      const here = () => {
        worker?.terminate();
        worker = undefined;
        resolve(glyphField(...glyph));
      };
      if (!worker) {
        setTimeout(here);
        return;
      }
      worker.onmessage = ({ data }: MessageEvent<Field>) => resolve(data);
      worker.onmessageerror = here;
      worker.onerror = (event) => {
        event.preventDefault();
        here();
      };
      worker.postMessage(glyph);
    });
  return { make, close: () => worker?.terminate() };
}

const faces = [
  "dela",
  "rocknroll",
  "serif",
  "sans",
  "medium",
  "shape",
] as const satisfies readonly Face[];
export type GlyphName = `${Face} ${string}`;
export type Glyph = { name: GlyphName; face: Face; character: string };
/** The glyphs of a title, once for each time it uses them. */
export const glyphsOf = (letters: Scene["letters"]): Glyph[] =>
  faces.flatMap((face) =>
    Array.from(letters[face] ?? "", (character) => ({
      name: `${face} ${character}` as const,
      face,
      character,
    })),
  );

/** Makes one glyph after the other, a task each, to keep startup responsive. */
export function glyphMaker() {
  const { make, close } = fieldMaker();
  async function shape({
    face,
    character,
  }: Glyph): Promise<GlyphShape | undefined> {
    const glyph =
      face === "shape" ? draw(character) : write(fonts[face], character);
    if (!glyph) return undefined;
    const field = await make(glyph.pixels, glyph.ink);
    return { ...glyph.ink, ...field };
  }
  return { shape, close };
}
