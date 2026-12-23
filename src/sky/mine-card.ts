// The last card of STAR MINE. The sky opens and the two of them leap.
import { cloudArt, drawBackdrop, type Art } from "./art.ts";
import type { Card } from "./closing.ts";
import { createFlight } from "./flight.ts";
import { backOut, mix, span } from "./motion.ts";
import type { World } from "./world.ts";

export const mineCardArt: readonly Art[] = ["sea", "five", ...cloudArt];

export function createMineCard(world: World): Card {
  const { painter, shapes, art } = world;
  const flight = createFlight(24);
  return {
    covers: true,
    middle: 522,
    steps: [
      { from: 0, pause: 0.42, tint: [1.15, 0.95, 0.6] },
      { from: 400, pause: 0.5, tint: [1.4, 1, 0.45] },
      { from: 450, pause: 0.7, tint: [1.5, 0.95, 0.4] },
      { from: 500, pause: 0.95, tint: [1.3, 1.1, 1.3] },
    ],
    step(dt) {
      flight.step(dt, 0.5, 0.1, 0.12);
    },
    draw({ open, hit, tint }) {
      const { time } = world;
      const age = Math.min(30, time - hit);
      drawBackdrop(painter, art.get("sea"), {
        y: -14,
        scale: 1.1 + Math.max(0, age) * 0.0014,
        alpha: open,
      });
      flight.draw(painter, art.clouds(), {
        y: 250,
        near: 1.3,
        alpha: open * 0.85,
      });
      painter.draw(shapes.glow, {
        x: 640,
        y: 400,
        width: 1500,
        height: 1080,
        tint,
        alpha: open * (0.5 + 0.06 * Math.sin(time * 3.4)),
        add: 1,
      });
      const five = art.get("five");
      if (five) {
        // They meet in the air at the moment the total lands.
        const leap = backOut(span(time, hit - 0.16, 0.36), 1.25);
        const height = 830;
        painter.draw(five, {
          x: 640,
          y: mix(940, 452, leap) + Math.sin(time * 2) * 5,
          width: (height * five.width) / five.height,
          height,
          alpha: open * span(time, hit - 0.16, 0.12),
        });
      }
      painter.draw(shapes.glow, {
        x: 640,
        y: 640,
        width: 1700,
        height: 470,
        tint: [0.75, 0.93, 1.1],
        alpha: open * 0.62,
      });
    },
  };
}
