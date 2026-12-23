import { burst, glints, solid } from "../effects.ts";
import { overshoot, placeAbout, smooth, span, strike } from "../math.ts";
import { layer, type Colors } from "../metal.ts";
import { hop, passing } from "../motion.ts";
import type { Metal, Motion, Scene } from "../stage.ts";

// The music of the practice stage starts a little after the lever. The two
// sticks on the board behind the words meet on its second beat.
const beat = 0.343;
const start = 0.084;
export const tick = start + beat;
const seconds = 1.69;
const exit = 1.42;

const chalk: Colors = ["#7f95bd", "#c4d2e8", "#f4f8ff", "#ffffff", "#ffffff"];
const night: Colors = ["#02040e", "#060b1e", "#0c1634", "#1e3260", "#7a94cc"];
const brass: Colors = ["#6a3a02", "#c8800c", "#ffc83a", "#ffe89a", "#fffbe6"];
const letters: Metal = [
  layer(chalk, {
    growth: 0.004,
    front: 0.045,
    back: -0.02,
    bevel: 0.012,
    reflection: 0.12,
    gradient: 0.9,
    highlight: 0.25,
  }),
  layer(night, {
    growth: 0.05,
    back: -0.12,
    reflection: 0.35,
    highlight: 0.3,
  }),
  layer(brass, {
    growth: 0.075,
    front: -0.08,
    back: -0.34,
    reflection: 0.8,
    highlight: 0.8,
  }),
];

/** 練習開始！ jumps out of the point where the two drumsticks meet. */
export const practice: Scene = {
  letters: { medium: "練習開始！" },
  seconds,
  pose: 1.38,
  shakes: [[tick, 0.06, 13]],
  compose(stage) {
    const [x, y] = [-4.35, -0.95];
    const contact = { x: x + 0.65, y: 2.12 };
    const line = stage.line("練習開始！", {
      face: "medium",
      width: 7.45,
      largest: 1.8,
      x: x + 0.2,
      y,
      gap: 0.05,
    });
    const group = placeAbout(x, y, { roll: 0.075 });

    return (t) => {
      const since = t - tick;
      if (since < 0) return;
      stage.ring(
        { ...contact, radius: 0.25 + since * 13.75, width: 0.16 },
        "#ffe2a0",
        0.8 * (1 - span(since, 0, 0.34)),
      );
      const flare = 0.6 * strike(t, tick, 11) * (1 - span(since, 0.2, 0.34));
      stage.glow(contact.x, contact.y, 2.25, "#ffd27a", flare);
      const motion: Motion = (letter, i) => {
        const at = tick + i * 0.022;
        if (t <= at) return undefined;
        const thrown = span(t, at, at + 0.15);
        const landed = overshoot(thrown, 1.7);
        const away = 1 - landed;
        return {
          x: (contact.x - letter.x) * away,
          y: 3.4 * away + hop(t, start + 3 * beat + i * 0.025, 0.18, 0.16),
          z: 0.7 * Math.sin(Math.PI * thrown),
          roll: away * 0.36 * (i - 2),
          scale: Math.max(0.05, landed),
          white: 0.85 * strike(t, at + 0.1, 10),
        };
      };
      solid(stage, line, letters, {
        motion,
        group,
        skew: 0.13,
        alpha: 1 - smooth(span(t, exit, seconds)),
        shadow: { color: "#10060a", alpha: 0.55 },
        sweep: passing(t, 0.95, 1.32, {
          path: [-9, 0],
          width: 0.8,
          strength: 0.8,
        }),
      });
      burst(stage, t, tick, {
        seed: 43,
        count: 20,
        ...contact,
        speed: [3, 10],
        life: [0.18, 0.43],
        size: [0.045, 0.105],
        colors: ["#fff0b0", "#ffb648", "#ffffff"],
        gravity: -6,
      });
      glints(stage, t, [
        [-7.2, -0.7, 0.78, 1],
        [-1.6, 0.35, 0.92, 1.1],
        [-5.1, -1.5, 1.08, 0.8],
      ]);
    };
  },
};
