// The sky above DUAL DRIVE. Tall pictures stand on top of each other, and the
// camera looks at them from one height.
import type { Art } from "./art.ts";
import { stageHeight, stageWidth, type Rgb } from "./gl.ts";
import { drift, mix } from "./motion.ts";
import type { World } from "./world.ts";

// From inside the clouds to the moon, one tall picture for every stage. The
// lower edge of each melts into the one below it.
const layers = [
  "climbCloud",
  "climbBlue",
  "climbDusk",
  "climbStars",
  "climbEarth",
  "climbMoon",
] as const satisfies readonly Art[];
/** Stands in for a picture that is still on its way. */
const mist: readonly Rgb[] = [
  [0.7, 0.86, 0.97],
  [0.22, 0.52, 0.92],
  [0.95, 0.6, 0.46],
  [0.2, 0.2, 0.52],
  [0.1, 0.16, 0.42],
  [0.1, 0.12, 0.34],
];

const page = { width: 1360, height: 2418, melt: 450 };
export const storey = page.height - page.melt;
/** Nothing lies above the moon. */
export const isTop = (stage: number) => !layers[stage];
/** How high the camera stands after some games in one stage. It comes closer
    and closer to the next one without reaching it. */
export function altitude(stage: number, games: number) {
  const floor = (stage - 1) * storey;
  const start = floor + (stage > 1 ? page.melt : 50);
  // The moon grows for longer, but its edge always stays in the picture.
  const last = isTop(stage);
  const end = floor + (last ? 860 : storey - 760);
  return mix(start, end, 1 - Math.exp(-games * (last ? 0.14 : 0.3)));
}

export function createSky(world: World) {
  const { art, painter, shapes } = world;
  /** Stacks the pictures as the camera sees them from one height. */
  return function drawSky(
    from: number,
    alpha: number,
    zoom = 1,
    eye = { x: 0, y: 0 },
  ) {
    for (const [i, name] of layers.entries()) {
      const floor = i * storey;
      if (floor > from + stageHeight + 40) continue;
      if (floor + page.height < from - 40) continue;
      const picture = art.get(name);
      if (picture)
        painter.draw(picture, {
          x: mix(
            eye.x,
            stageWidth / 2 + drift(world.time * 0.05, 1) * 14,
            zoom,
          ),
          y: mix(eye.y, stageHeight - (floor + page.height / 2 - from), zoom),
          width: page.width * zoom,
          height: page.height * zoom,
          alpha,
        });
      else
        painter.draw(shapes.dot, {
          x: stageWidth / 2,
          y: stageHeight / 2,
          width: 2000,
          height: 2000,
          tint: mist[i],
          alpha,
        });
    }
  };
}
