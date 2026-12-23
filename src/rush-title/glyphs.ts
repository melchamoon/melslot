import { cell, distanceField, em } from "./field.ts";
import FieldWorker from "./field-worker.ts?worker&inline";

/** The size of a glyph's ink in em. `middle` is its height over the baseline. */
export type Ink = { width: number; height: number; middle: number };
export type GlyphShape = Ink & { field: Float32Array };

const font = `400 ${em}px Dela, sans-serif`;

function sheet(size: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return undefined;
  ctx.font = font;
  return ctx;
}

// WebKit reports the full width of ！ as its bounds. Measure the painted pixels
// instead, so the type is set the same in every browser.
function bounds(character: string) {
  const size = em * 2;
  const ctx = sheet(size);
  if (!ctx) return undefined;
  const [x, y] = [em / 2, em * 1.4];
  ctx.fillText(character, x, y);
  const { data } = ctx.getImageData(0, 0, size, size);
  let [left, right, top, bottom] = [size, 0, size, 0];
  for (let i = 0; i < size * size; i++) {
    if (data[i * 4 + 3] < 128) continue;
    const [column, row] = [i % size, Math.floor(i / size)];
    left = Math.min(left, column);
    right = Math.max(right, column + 1);
    top = Math.min(top, row);
    bottom = Math.max(bottom, row + 1);
  }
  if (left >= right) return undefined;
  return {
    width: right - left,
    height: bottom - top,
    x: (left + right) / 2 - x,
    y: (top + bottom) / 2 - y,
  };
}

// The ink goes to the middle of its cell.
function draw(character: string) {
  const box = bounds(character);
  const ctx = sheet(cell);
  if (!box || !ctx) return undefined;
  ctx.fillText(character, cell / 2 - box.x, cell / 2 - box.y);
  const { data } = ctx.getImageData(0, 0, cell, cell);
  const coverage = new Uint8Array(cell * cell);
  coverage.forEach((_, i) => {
    coverage[i] = data[i * 4 + 3];
  });
  return {
    coverage,
    ink: {
      width: box.width / em,
      height: box.height / em,
      middle: -box.y / em,
    },
  };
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
  const make = (coverage: Uint8Array<ArrayBuffer>) =>
    new Promise<Float32Array>((resolve) => {
      const here = () => {
        worker?.terminate();
        worker = undefined;
        resolve(distanceField(coverage));
      };
      if (!worker) {
        setTimeout(here);
        return;
      }
      worker.onmessage = ({ data }: MessageEvent<Float32Array>) =>
        resolve(data);
      worker.onmessageerror = here;
      worker.onerror = (event) => {
        event.preventDefault();
        here();
      };
      worker.postMessage(coverage);
    });
  return { make, close: () => worker?.terminate() };
}

/** Hands over the shapes one by one, a task each, to keep startup responsive. */
export async function* shapes(characters: Iterable<string>) {
  const { make, close } = fieldMaker();
  try {
    for (const character of new Set(characters)) {
      const glyph = draw(character);
      if (!glyph) return;
      const field = await make(glyph.coverage);
      yield { character, ...glyph.ink, field };
    }
  } finally {
    close();
  }
}
