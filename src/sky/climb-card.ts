import type { Card } from "./closing.ts";
import { decay } from "./motion.ts";
import type { World } from "./world.ts";

/** The total stands in front of the highest sky that they have reached. */
export function createClimbCard(world: World): Card {
  const { painter, shapes } = world;
  return {
    covers: false,
    middle: 400,
    steps: [
      { from: 0, pause: 0.42, tint: [1.15, 0.95, 0.6] },
      { from: 1000, pause: 0.5, tint: [1.4, 1, 0.45] },
      { from: 2400, pause: 0.7, tint: [1.5, 0.95, 0.4] },
      { from: 4000, pause: 0.95, tint: [1.3, 1.1, 1.3] },
    ],
    draw({ open, hit, tint }) {
      const { time } = world;
      const beat = decay(time - hit, 0.2);
      painter.draw(shapes.glow, {
        x: 640,
        y: 400,
        width: 1700,
        height: 1000,
        tint,
        alpha: open * (0.34 + 0.05 * Math.sin(time * 3.4) + 0.3 * beat),
        add: 1,
      });
    },
  };
}
