import { solid } from "../effects.ts";
import { clamp, fullTurn, scatter, smooth, span } from "../math.ts";
import { face, layer } from "../metal.ts";
import type { Metal, Motion, Scene } from "../stage.ts";

const seconds = 2;
const exit = 1.65;
const y = -1.42;
const moonlit: Metal = [
  face(["#7fa9c4", "#b4d6e8", "#e4f4fb", "#ffffff", "#ffffff"], {
    bevel: 0.026,
    chamfer: 0.08,
    reflection: 0.45,
    gradient: 0.5,
    highlight: 0.35,
    edge: 0,
  }),
  layer(["#04101f", "#0a2038", "#14365a", "#3f78a8", "#c8ecff"], {
    growth: 0.036,
    front: -0.01,
    back: -0.14,
    reflection: 0.7,
    highlight: 0.6,
  }),
];

/**
 * 夜の公園 in the night mist. The mist drifts in, and the letters show wherever
 * it clears. Nothing flashes or shakes: the park is a quiet place.
 */
export const park: Scene = {
  letters: { serif: "夜の公園" },
  seconds,
  pose: 1.35,
  shakes: [],
  compose(stage) {
    const line = stage.line("夜の公園", {
      face: "serif",
      width: 7.6,
      largest: 1.42,
      y,
      gap: 0.26,
    });

    function mist(
      t: number,
      {
        seed,
        count,
        z,
        alpha,
      }: Record<"seed" | "count" | "z" | "alpha", number>,
    ) {
      for (let i = 0; i < count; i++) {
        const chance = (k: number) => scatter(seed, i, k);
        const along = (chance(1) + t * (0.05 + 0.05 * chance(2))) % 1;
        stage.sprite({
          kind: "smoke",
          x: 18 * along - 9,
          y: y + (chance(3) - 0.5) * 1.5,
          z,
          size: 1.3 + 1.2 * chance(4),
          color: [0.66, 0.78, 0.92],
          alpha:
            alpha * Math.sin(Math.PI * clamp(along)) * (0.6 + 0.4 * chance(5)),
          roll: chance(6) * fullTurn + t * 0.25,
          shade: chance(7),
          detail: chance(8),
        });
      }
    }

    return (t) => {
      const clearing = smooth(span(t, 0.45, 1.05));
      const closing = 0.5 * span(t, exit - 0.05, exit + 0.12);
      const thick = smooth(span(t, 0, 0.3)) * (1 - 0.48 * clearing) + closing;
      const left = 1 - span(t, exit + 0.12, seconds);
      const alpha = 1 - smooth(span(t, exit, seconds));
      const motion: Motion = (_, i) => {
        const shown = smooth(span(t, 0.3 + i * 0.09, 0.78 + i * 0.09));
        return { x: 0.1 * (t - 1) - 0.3 * (1 - shown), alpha: shown };
      };
      mist(t, { seed: 5, count: 30, z: -0.3, alpha: 0.2 * thick * left });
      solid(stage, line, moonlit, {
        motion,
        alpha,
        shadow: { color: "#050d24", alpha: 0.75, spread: [0.05, 0.2] },
        halo: { color: "#8cc4ff", alpha: 0.13, spread: [0.03, 0.16] },
      });
      const thin = 0.16 * (thick * 0.9 + 0.12) * left;
      mist(t, { seed: 8, count: 9, z: 0.5, alpha: thin });
    };
  },
};
