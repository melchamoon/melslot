// Display lettering for the SKY BONUS stages. Each face is drawn once from a
// bundled font, so any letter can jump, glow or burst on its own.
import type { Painter, Quad, Sprite } from "./gl.ts";

export type FaceStyle = {
  family: string;
  letters: string;
  /** Fill from top to bottom. */
  fill: readonly (readonly [number, string])[];
  /** Outlines from the outside in, as a share of the letter height. */
  edges: readonly (readonly [number, string])[];
  slant?: number;
  /** Drop side under the letter, as a share of its height. */
  depth?: readonly [number, string];
  gloss?: number;
  /** Room between two letters, as a share of their height. */
  space?: number;
  /** Pixels per em in the sheet. Bigger lettering needs more. */
  em?: number;
};
type Letter = { sprite: Sprite; advance: number };
export type Face = { letters: Map<string, Letter>; pad: number; em: number };

export async function createFace(painter: Painter, style: FaceStyle) {
  const em = style.em ?? 176;
  const font = `900 ${em}px ${style.family}`;
  await document.fonts.load(font, style.letters).catch(() => []);
  const rim = Math.max(0, ...style.edges.map(([width]) => width));
  const slant = style.slant ?? 0.16;
  const pad = Math.ceil(em * (rim + (style.depth?.[0] ?? 0) + slant * 0.6)) + 6;
  const canvas = document.createElement("canvas");
  const pen = canvas.getContext("2d");
  if (!pen) throw Error("sky lettering");
  pen.font = font;
  const height = Math.ceil(em * 1.08) + pad * 2;
  const places: { letter: string; x: number; y: number; width: number }[] = [];
  let x = 0;
  let y = 0;
  const limit = 2048;
  for (const letter of new Set(style.letters)) {
    const width = Math.ceil(pen.measureText(letter).width) + pad * 2;
    if (x + width > limit) {
      x = 0;
      y += height;
    }
    places.push({ letter, x, y, width });
    x += width;
  }
  canvas.width = limit;
  canvas.height = y + height;
  pen.font = font;
  pen.textBaseline = "alphabetic";
  pen.lineJoin = "round";
  for (const place of places) {
    const { letter, width } = place;
    pen.save();
    pen.beginPath();
    pen.rect(place.x, place.y, width, height);
    pen.clip();
    const base = place.y + pad + em * 0.9;
    pen.translate(place.x + pad, base);
    pen.transform(1, 0, -slant, 1, -em * 0.36 * slant, 0);
    const [depth, side] = style.depth ?? [0, "#000"];
    for (let drop = Math.round(depth * em); drop > 0; drop -= 2) {
      pen.lineWidth = rim * em * 2;
      pen.strokeStyle = side;
      pen.strokeText(letter, drop * slant, drop);
    }
    for (const [edge, colour] of style.edges) {
      pen.lineWidth = edge * em * 2;
      pen.strokeStyle = colour;
      pen.strokeText(letter, 0, 0);
    }
    const fill = pen.createLinearGradient(0, -em * 0.76, 0, em * 0.06);
    for (const [at, colour] of style.fill) fill.addColorStop(at, colour);
    pen.fillStyle = fill;
    pen.fillText(letter, 0, 0);
    if (style.gloss) {
      // The upper half catches the sky without crossing the outline.
      pen.globalCompositeOperation = "source-atop";
      pen.beginPath();
      pen.rect(-pad, -em * 0.76, width * 1.2, em * 0.36);
      pen.clip();
      pen.fillStyle = `rgba(255,255,255,${style.gloss})`;
      pen.fillText(letter, 0, 0);
    }
    pen.restore();
  }
  const sheet = painter.load(canvas, canvas.width, canvas.height);
  const letters = new Map<string, Letter>(
    places.map(({ letter, x: left, y: top, width }) => [
      letter,
      {
        sprite: painter.cell(sheet, left, top, width, height),
        advance: width - pad * 2 + em * (style.space ?? 0),
      },
    ]),
  );
  return { letters, pad, em } satisfies Face;
}

export type Writing = {
  x: number;
  y: number;
  /** Cap height of the line in stage units. */
  size: number;
  align?: "left" | "center" | "right";
  gap?: number;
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
const capShare = 0.72;

export function measure(face: Face, text: string, size: number, gap = 0) {
  const scale = size / (face.em * capShare);
  return Array.from(text).reduce(
    (sum, letter) =>
      sum + (face.letters.get(letter)?.advance ?? 50) * scale + gap,
    -gap,
  );
}

export function write(painter: Painter, face: Face, text: string, at: Writing) {
  const { size, gap = 0, align = "center" } = at;
  const scale = size / (face.em * capShare);
  const length = measure(face, text, size, gap);
  let x =
    at.x - (align === "center" ? length / 2 : align === "right" ? length : 0);
  const glyphs = Array.from(text);
  for (const [i, glyph] of glyphs.entries()) {
    const letter = face.letters.get(glyph);
    const advance = (letter?.advance ?? 50) * scale;
    if (letter) {
      const own = at.each?.(i, glyphs.length);
      const grow = scale * (own?.scale ?? 1);
      painter.draw(letter.sprite, {
        ...at.look,
        ...own?.look,
        x: x + advance / 2 + (own?.dx ?? 0),
        // The cap line sits a little above the middle of its cell.
        y: at.y + (own?.dy ?? 0),
        width: letter.sprite.width * grow,
        height: letter.sprite.height * grow,
        ay: (face.pad + face.em * (0.9 - capShare / 2)) / letter.sprite.height,
      });
    }
    x += advance + gap;
  }
  return length;
}
