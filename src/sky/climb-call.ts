// 「もっと高く！」 marks a new stage. The new sky is the star, so it stays small
// and lands softly.
import { stageWidth, type Sprite } from "./gl.ts";
import { backOut, mix, smooth, span } from "./motion.ts";
import type { World } from "./world.ts";

/** It stands on the line of its foot, clear of the two and their guitar. */
const place = { x: stageWidth / 2, foot: 690, width: 640 };

export function createCall(world: World) {
  const { painter, shapes, art } = world;
  let start = Infinity;
  let away = Infinity;
  /** The light runs over the letters in narrow slices of the picture. */
  function sweep(sprite: Sprite, share: number, y: number, height: number) {
    const slices = 14;
    const { u0, u1 } = sprite;
    const width = 0.012;
    const head = mix(-0.2, 1.2, share);
    for (let i = 0; i < slices; i++) {
      const u = head + (i - slices / 2) * width;
      if (u < 0 || u + width > 1) continue;
      const from = mix(u0, u1, u);
      painter.draw(
        { ...sprite, u0: from, u1: from + (u1 - u0) * width },
        {
          x: place.x + (u + width / 2 - 0.5) * place.width,
          y,
          width: place.width * width,
          height,
          add: 1,
          alpha: 0.5 * Math.sin(((i + 0.5) / slices) * Math.PI) ** 2,
        },
      );
    }
  }
  return {
    /** The whole call lands at one moment. */
    begin(at: number, until: number) {
      start = at;
      away = until;
    },
    /** Another game does not wait for it. */
    leave() {
      if (world.time < start) start = Infinity;
      away = Math.min(away, world.time);
    },
    draw() {
      const { time, calm } = world;
      const sheet = art.get("climbCall");
      const age = time - start;
      if (!sheet || age < 0 || time > away + 0.24) return;
      const height = (place.width * sheet.height) / sheet.width;
      const go = smooth(span(time, away, 0.24));
      const y = place.foot - height / 2 - (calm ? 0 : go * 70);
      painter.draw(shapes.glow, {
        x: place.x,
        y,
        width: 900,
        height: 380,
        tint: [1, 0.72, 0.24],
        alpha: 0.2 * span(age, 0, 0.2) * (1 - go),
        add: 1,
      });
      const size = calm ? 1 : mix(1.35, 1, backOut(span(age, 0, 0.2), 1.4));
      painter.draw(sheet, {
        x: place.x,
        y,
        width: place.width * size,
        height: height * size,
        alpha: span(age, 0, calm ? 0.2 : 0.09) * (1 - go),
      });
      if (!calm && !go) sweep(sheet, span(age, 0.38, 0.45), y, height);
    },
  };
}
