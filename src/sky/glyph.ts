import type { Quad, Sprite } from "./gl.ts";

type Look = Omit<Quad, "x" | "y" | "width" | "height">;
type GlyphEffect = { dx?: number; dy?: number; scale?: number; look?: Look };

export type GlyphLine = {
  x: number;
  y: number;
  align?: "left" | "center" | "right";
  look?: Look;
  each?: (index: number, count: number) => GlyphEffect;
};

export function lineStart({ x, align = "center" }: GlyphLine, length: number) {
  return x - (align === "center" ? length / 2 : align === "right" ? length : 0);
}

export function glyphQuad(
  sprite: Sprite,
  line: GlyphLine,
  effect: GlyphEffect | undefined,
  center: number,
  scale: number,
): Quad {
  const grow = scale * (effect?.scale ?? 1);
  return {
    ...line.look,
    ...effect?.look,
    x: center + (effect?.dx ?? 0),
    y: line.y + (effect?.dy ?? 0),
    width: sprite.width * grow,
    height: sprite.height * grow,
  };
}
