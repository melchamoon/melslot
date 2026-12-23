import { burst, rising, solid } from "../effects.ts";
import { mix, overshoot, span, strike } from "../math.ts";
import {
  face,
  gold,
  navy,
  paleGold,
  plate,
  rim,
  silver,
  type Colors,
} from "../metal.ts";
import { glancing, land, together } from "../motion.ts";
import type { Metal, Motion, Scene, Stage } from "../stage.ts";

// The two rows land on the first two beats, and 超 breaks in on the fourth.
const beat = 1 / 3;
const [topLands, bottomLands] = [beat, 2 * beat];
/** The title is a session challenge like any other up to here. */
export const superMoment = 4 * beat;
const slammed = superMoment + 0.12;

const water: Colors = ["#03306e", "#0a78d8", "#38c0ff", "#c4f4ff", "#ffffff"];
const ember: Colors = ["#4a0a00", "#c42a04", "#ff7a14", "#ffd24a", "#fffbe0"];
const wine: Colors = ["#140202", "#3a0606", "#7a1010", "#e04a2a", "#ffc0a0"];
const scarlet: Colors = ["#2a0206", "#6a0610", "#c0141c", "#ff5a4a", "#ffd0c0"];
const cut = { bevel: 0.045, chamfer: 0.5, highlight: 1.1, edge: 0.15 };
const blueLetters: Metal = [
  face(water, { ...cut, gradient: 0.9 }),
  plate(navy, { growth: 0.055 }),
  rim(silver),
];
const hotLetters: Metal = [
  face(ember, { ...cut, bevel: 0.04, gradient: 0.85, highlight: 1.2 }),
  plate(wine, { growth: 0.052 }),
  rim(gold),
];
const crownLetter: Metal = [
  face(paleGold, {
    bevel: 0.06,
    chamfer: 0.65,
    gradient: 0.9,
    highlight: 1.5,
    edge: 0.25,
  }),
  plate(scarlet, { growth: 0.045 }),
  rim(gold, { growth: 0.075 }),
];

function rows(stage: Stage) {
  const type = { width: 10.4, largest: 2.15 };
  return [
    {
      line: stage.line("セッション", { ...type, x: 1.7, y: -1.08 }),
      from: "left",
      at: topLands,
      /** Alone, the row stands in the middle of the LCD. */
      aside: -2.15,
    },
    {
      line: stage.line("チャレンジ", { ...type, x: 2.3, y: -2.76 }),
      from: "right",
      at: bottomLands,
      aside: -1.85,
    },
  ] as const;
}
type Row = ReturnType<typeof rows>[number];

const floating = (t: number, row: Row, i: number) =>
  0.05 *
  span(t, 1.1, 1.5) *
  Math.sin((t - 1.1) * 2.6 + i * 0.6 + (row.from === "right" ? 1.2 : 0));
const arriving =
  (t: number, row: Row): Motion =>
  (_, i) => {
    const at = row.at - 0.1 + i * 0.025;
    return together(
      land(t, at, { from: row.from, distance: 14, lasts: 0.14, shock: 0.1 }),
      {
        x: row.aside,
        y: floating(t, row, i),
        white: 0.5 * strike(t, at, 9),
      },
    );
  };

function challenge(stage: Stage) {
  const both = rows(stage);
  return (t: number) => {
    const warmth =
      0.1 * span(t, topLands, bottomLands) + 0.12 * strike(t, bottomLands, 4);
    stage.glow(0, -2, 7.5, "#2a9aff", warmth);
    for (const row of both)
      solid(stage, row.line, blueLetters, {
        motion: arriving(t, row),
        shadow: { color: "#10060a", alpha: 0.62 },
        halo: { color: "#2aa0ff", alpha: 0.24 },
        sweep: glancing(t, 0.86, 1.7, {
          path: [-8, 8],
          width: 0.9,
          strength: 0.7,
        }),
      });
    const sparks = {
      life: [0.3, 0.75],
      colors: ["#ffffff", "#8ae4ff"],
      gravity: -8,
    } as const;
    burst(stage, t, topLands, {
      ...sparks,
      seed: 31,
      count: 34,
      x: -0.45,
      y: -1.6,
      box: [7, 0.4],
      speed: [5, 15],
    });
    burst(stage, t, bottomLands, {
      ...sparks,
      seed: 32,
      count: 40,
      y: -3.2,
      box: [8, 0.4],
      speed: [5, 16],
    });
    rising(stage, t, bottomLands, { count: 26, color: [0.6, 0.88, 1] });
  };
}

function intrusion(stage: Stage) {
  const both = rows(stage);
  const crown = stage.line("超", { em: 3.75, x: -5.55, y: -1.98 });
  const [middle, side] = [-2.1, -5.4];

  function words(t: number) {
    const pushed = overshoot(span(t, slammed - 0.03, slammed + 0.13), 1.8);
    for (const row of both) {
      // The blow travels through the row and turns one letter after another.
      const turns = (x: number) => slammed + Math.max(0, x + 3) * 0.022;
      const motion =
        (hot: boolean): Motion =>
        ({ x }, i) => {
          const at = turns(x);
          if (hot !== t >= at) return undefined;
          return {
            x: mix(row.aside, 0, pushed),
            y: floating(t, row, i),
            scale: 1 + 0.22 * strike(t, at, 10),
            white: hot
              ? 0.8 * strike(t, at, 8)
              : 0.5 * strike(t, superMoment, 8),
          };
        };
      const shadow = { color: "#10060a", alpha: 0.62 };
      solid(stage, row.line, blueLetters, {
        motion: motion(false),
        shadow,
        halo: { color: "#2aa0ff", alpha: 0.24 },
      });
      solid(stage, row.line, hotLetters, {
        motion: motion(true),
        shadow,
        halo: { color: "#ff9a20", alpha: 0.22 },
        heat: 0.45 * strike(t, slammed + 0.1, 3),
        sweep: glancing(t, slammed + 0.55, 1.7, {
          path: [-6, 10],
          width: 0.9,
          strength: 0.7,
        }),
      });
    }
    solid(stage, crown, crownLetter, {
      motion: () =>
        together(
          land(t, slammed, {
            from: "front",
            distance: 13,
            lasts: 0.13,
            shock: 0.8,
          }),
          { scale: 1 + 0.02 * Math.sin(t * 5.7) },
        ),
      shadow: { color: "#10060a", alpha: 0.7 },
      halo: { color: "#ffb030", alpha: 0.32 },
      heat: 0.4 * strike(t, slammed, 4),
      sweep: glancing(t, slammed + 0.4, 1.7, {
        path: [-9, -2],
        width: 0.9,
        strength: 0.7,
      }),
    });
  }

  function blow(t: number) {
    burst(stage, t, slammed, {
      seed: 22,
      count: 120,
      x: side,
      y: middle,
      speed: [7, 25],
      life: [0.35, 0.95],
      colors: ["#fff3b0", "#ffb040", "#ff6a1a"],
      gravity: -8,
    });
    burst(stage, t, superMoment, {
      seed: 23,
      count: 70,
      y: middle,
      box: [10, 2],
      speed: [5, 20],
      life: [0.35, 0.8],
      colors: ["#ffffff", "#ffd890"],
    });
    rising(stage, t, slammed, { count: 34, color: [1, 0.75, 0.3] });
    const since = t - slammed;
    if (since > 0) {
      const at = { x: side, y: middle };
      const left = 1 - span(since, 0, 0.4);
      stage.ring(
        { ...at, radius: since * 27, width: 0.5 },
        "#ffe0a0",
        0.9 * left,
      );
      stage.speedLines(
        { ...at, radius: 4 + since * 8, seed: Math.floor(t * 30) },
        "#ffe8b0",
        0.5 * left,
      );
    }
    stage.flash(
      "#fff4e0",
      0.42 * (1 - span(t, superMoment, superMoment + 0.14)),
    );
  }

  return (t: number) => {
    stage.glow(0, -2.2, 8.5, "#ff8a1a", 0.13 + 0.28 * strike(t, slammed, 4));
    words(t);
    blow(t);
  };
}

const shakes = [
  [topLands, 0.09, 12],
  [bottomLands, 0.1, 12],
] as const;
/** セッションチャレンジ: one row flies in from each side. */
export const session: Scene = {
  letters: { dela: "セッションチャレンジ" },
  seconds: Infinity,
  pose: 3,
  shakes,
  compose: challenge,
};
/**
 * 超セッションチャレンジ. The usual title is already complete when 超 slams into it,
 * pushes it aside and sets it alight.
 */
export const superSession: Scene = {
  letters: { dela: "超セッションチャレンジ" },
  seconds: Infinity,
  pose: 3,
  shakes: [...shakes, [superMoment, 0.2], [slammed, 0.32, 8]],
  compose(stage) {
    const [usual, broken] = [challenge(stage), intrusion(stage)];
    return (t) => (t < superMoment ? usual : broken)(t);
  },
};
