// The foil numerals of the award screens, packed into one texture.
import { asset } from "../files.ts";
import type { Painter, Quad, Sprite } from "./gl.ts";

export const finishes = ["diamond", "gold", "prism"] as const;
export type Finish = (typeof finishes)[number];
const glyphs = "+0123456789";
// The plus is the widest glyph at 230 pixels.
const column = 240;
const row = 264;

export type Numerals = {
  sheet: ReadonlyMap<string, Sprite>;
};

async function picture(path: string) {
  const image = new Image();
  image.src = asset(path);
  await image.decode();
  return image;
}

export async function createNumerals(painter: Painter): Promise<Numerals> {
  const canvas = document.createElement("canvas");
  canvas.width = column * glyphs.length;
  canvas.height = row * finishes.length;
  const pen = canvas.getContext("2d");
  if (!pen) throw Error("sky numerals");
  const cells: { key: string; x: number; y: number; w: number; h: number }[] =
    [];
  await Promise.all(
    finishes.flatMap((finish, line) =>
      Array.from(glyphs, async (glyph, i) => {
        const name = glyph === "+" ? "plus" : glyph;
        const image = await picture(`assets/drive-${finish}-${name}.webp`);
        const { naturalWidth: w, naturalHeight: h } = image;
        const x = i * column + Math.floor((column - w) / 2);
        const y = line * row + Math.floor((row - h) / 2);
        pen.drawImage(image, x, y);
        cells.push({ key: finish + glyph, x, y, w, h });
      }),
    ),
  );
  const texture = painter.load(canvas, canvas.width, canvas.height);
  return {
    sheet: new Map(
      cells.map(({ key, x, y, w, h }) => [
        key,
        painter.cell(texture, x, y, w, h),
      ]),
    ),
  };
}

const digitStep = 0.66;
const plusStep = 0.7;
export const numberLength = (text: string, height: number) =>
  Array.from(text).reduce(
    (sum, glyph) => sum + (glyph === "+" ? plusStep : digitStep) * height,
    0,
  );

export type NumberLook = {
  x: number;
  y: number;
  height: number;
  finish: Finish;
  align?: "left" | "center" | "right";
  look?: Omit<Partial<Quad>, "x" | "y" | "width" | "height">;
  each?: (
    index: number,
    count: number,
  ) => {
    dx?: number;
    dy?: number;
    scale?: number;
    look?: Omit<Partial<Quad>, "x" | "y" | "width" | "height">;
  };
};

export function drawNumber(
  painter: Painter,
  numerals: Numerals,
  text: string,
  at: NumberLook,
) {
  const { height, align = "center" } = at;
  const length = numberLength(text, height);
  let x =
    at.x - (align === "center" ? length / 2 : align === "right" ? length : 0);
  const count = text.length;
  for (const [i, glyph] of Array.from(text).entries()) {
    const sprite = numerals.sheet.get(at.finish + glyph);
    const advance = (glyph === "+" ? plusStep : digitStep) * height;
    if (sprite) {
      const own = at.each?.(i, count);
      // Every glyph shares the digit height. The plus is cut a little smaller.
      const grow =
        ((height * (glyph === "+" ? 0.72 : 1)) / sprite.height) *
        (own?.scale ?? 1);
      painter.draw(sprite, {
        ...at.look,
        ...own?.look,
        x: x + advance / 2 + (own?.dx ?? 0),
        y: at.y + (own?.dy ?? 0),
        width: sprite.width * grow,
        height: sprite.height * grow,
      });
    }
    x += advance;
  }
  return length;
}
