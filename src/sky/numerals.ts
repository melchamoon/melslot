// The foil numerals of the award screens, packed into one texture.
import { asset } from "../files.ts";
import type { Painter, Sprite } from "./gl.ts";
import { glyphQuad, lineStart, type GlyphLine } from "./glyph.ts";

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

const advanceOf = (glyph: string, height: number) =>
  (glyph === "+" ? 0.7 : 0.66) * height;
export const numberLength = (text: string, height: number) =>
  Array.from(text).reduce((sum, glyph) => sum + advanceOf(glyph, height), 0);

type NumberLook = GlyphLine & {
  height: number;
  finish: Finish;
};

export function drawNumber(
  painter: Painter,
  numerals: Numerals,
  text: string,
  at: NumberLook,
) {
  const { height } = at;
  const length = numberLength(text, height);
  let x = lineStart(at, length);
  const count = text.length;
  for (const [i, glyph] of Array.from(text).entries()) {
    const sprite = numerals.sheet.get(at.finish + glyph);
    const advance = advanceOf(glyph, height);
    if (sprite) {
      // The plus is cut a little smaller than the digits.
      const scale = (height * (glyph === "+" ? 0.72 : 1)) / sprite.height;
      painter.draw(
        sprite,
        glyphQuad(sprite, at, at.each?.(i, count), x + advance / 2, scale),
      );
    }
    x += advance;
  }
  return length;
}
