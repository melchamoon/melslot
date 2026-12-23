import { burst, puff, solid } from "../effects.ts";
import { easeOut, mix, smooth, span, strike } from "../math.ts";
import { face, ink, layer, white } from "../metal.ts";
import { hop, leaving, passing, pop, together } from "../motion.ts";
import type { Metal, Motion, Pose, Scene } from "../stage.ts";

/** 歩 turns over into 回, and the color comes back to the line from there. */
const turn = 0.17;
/** The dots of … have run together into ！. */
const complete = 0.34;
const exit = 2.33;
const seconds = 2.63;
/** When each word of the failure screen gives way to its new letter. */
export const relit = [0.1, 0.065, 0.03, 0, 0].map((late) => turn + late);

/**
 * もう一歩… as the failure screen writes it: the left edge, the width and the
 * size of each letter, as shares of the LCD's width.
 */
export const failureWords = [
  { left: 0.2377, width: 0.08712, size: 0.085 },
  { left: 0.32481, width: 0.08713, size: 0.085 },
  { left: 0.41394, width: 0.11613, size: 0.114 },
  { left: 0.53006, width: 0.11613, size: 0.114 },
  { left: 0.64618, width: 0.11613, size: 0.114 },
] as const;
/** Its baseline, as a share of the LCD's width from the top. */
export const failureBaseline = 0.47695;
const middleOf = ({ left, width }: (typeof failureWords)[number]) =>
  (left + width / 2 - 0.5) * 16;
const ground = (9 / 32 - failureBaseline) * 16;

// The line then hops on to the meter of the practice stage, beside the face.
const flight = { x: -2.42, y: 1.98, tilt: 0.06, size: 1.17, seconds: 0.3 };
const jumps = (i: number) => 0.94 + i * 0.035;

const hot: Metal = [
  face(["#8a1c00", "#f05a08", "#ffa81c", "#ffe064", "#fffbe0"], {
    bevel: 0.034,
    chamfer: 0.35,
    gradient: 0.9,
    highlight: 0.9,
    edge: 0.08,
  }),
  layer(ink, {
    growth: 0.05,
    back: -0.13,
    bevel: 0.015,
    reflection: 0.6,
    highlight: 0.4,
  }),
  layer(white, {
    growth: 0.09,
    front: -0.05,
    back: -0.24,
    reflection: 0.4,
    highlight: 0.3,
  }),
  layer(["#4a1000", "#a83004", "#f0641a", "#ffb070", "#fff0dc"], {
    growth: 0.13,
    front: -0.1,
    back: -0.34,
    reflection: 0.7,
    highlight: 0.5,
  }),
];

/**
 * もう一回！ grows out of the もう一歩… of the failure screen. Nothing tells the
 * comeback from a failure until 歩 turns over.
 */
export const retry: Scene = {
  letters: { rocknroll: "もう一回！", shape: "・" },
  seconds,
  pose: 1.6,
  shakes: [
    [turn, 0.07, 13],
    [complete, 0.11, 12],
  ],
  compose(stage) {
    const letters = Array.from("もう一回！", (character, i) => {
      const em = failureWords[i].size * 16;
      const [letter] = stage.line(character, {
        face: "rocknroll",
        em,
        // ！ stands at the left edge of its box.
        x: middleOf(failureWords[i]) - (i === 4 ? 0.36 : 0),
        y: ground + 0.38 * em,
      });
      return letter;
    });
    const [turning, last] = [letters[3], letters[4]];
    const dot = stage.line("・", { face: "shape", em: 1, y: 0 })[0];
    const centre = { x: turning.x, y: ground + 0.38 * turning.em };

    /** Where a letter is on its way from the failure words to the meter. */
    function travelling(t: number, i: number): Pose {
      const at = jumps(i);
      const flown = smooth(span(t, at, at + flight.seconds));
      const height = 4 * flown * (1 - flown);
      const size = mix(1, flight.size, flown);
      const tilt = flight.tilt * flown;
      const [c, s] = [Math.cos(tilt) * size, Math.sin(tilt) * size];
      const [dx, dy] = [letters[i].x - centre.x, letters[i].y - centre.y];
      const since = t - at - flight.seconds;
      const squash =
        since > 0 ? 0.16 * Math.exp(-since * 13) * Math.cos(since * 42) : 0;
      return {
        x: dx * c - dy * s - dx + flight.x * flown,
        y: dx * s + dy * c - dy + flight.y * flown + 0.55 * height,
        roll: tilt - 0.16 * Math.sin(flown * Math.PI) * (i % 2 ? 1 : 0.6),
        scale: size * (1 + 0.08 * height),
        high: 1 - squash,
        wide: 1 + 0.6 * squash,
      };
    }
    const motion =
      (t: number): Motion =>
      (_, i) => {
        const out = leaving(t, exit, seconds);
        const moves = [travelling(t, i), { ...out, white: out.white / 2 }];
        if (letters[i] === last)
          return together(
            pop(t, complete, 0.03),
            { y: hop(t, complete, 0.22, 0.42) },
            ...moves,
          );
        const at = relit[i];
        if (t < at) return undefined;
        const turns = letters[i] === turning;
        return together(
          {
            y: hop(t, at, 0.2, turns ? 0.42 : 0.22),
            scale: 1 + 0.24 * strike(t, at, 12),
            white: (turns ? 0.3 : 0.55) * strike(t, at, 15),
            swing: turns
              ? -1.45 * (1 - easeOut(span(t, turn, turn + 0.11)))
              : 0,
          },
          ...moves,
          { y: hop(t, 1.66 + i * 0.03, 0.18, 0.16) },
        );
      };

    /** The three dots of … run together. */
    function dots(t: number) {
      if (t < turn || t >= complete) return;
      const near = span(t, turn, complete) ** 2;
      const x = mix(middleOf(failureWords[4]), last.x, near);
      const three = [-1, 0, 1].map((k) => ({
        ...dot,
        x: x + k * 0.56 * (1 - near),
        y: ground + 0.68 - 0.3 * near,
        em: 0.3 + 0.12 * near,
      }));
      stage.letters(three, hot, { white: 0.6 * strike(t, turn, 8) });
    }
    function sparks(t: number) {
      burst(stage, t, turn, {
        seed: 3,
        count: 46,
        ...centre,
        speed: [3.5, 11.5],
        life: [0.25, 0.6],
        colors: ["#fff0a0", "#ff9a3a", "#ffffff"],
        gravity: -5,
      });
      burst(stage, t, complete, {
        seed: 4,
        count: 30,
        x: last.x,
        y: centre.y,
        speed: [3.2, 10.4],
        life: [0.22, 0.54],
        size: [0.05, 0.11],
        colors: ["#fff0a0", "#ff9a3a"],
        gravity: -5,
      });
      const since = t - turn;
      if (since < 0) return;
      stage.ring(
        { ...centre, radius: 0.4 + since * 15, width: 0.26 },
        "#ffd890",
        0.7 * (1 - span(since, 0, 0.32)),
      );
    }

    return (t) => {
      const { alpha } = leaving(t, exit, seconds);
      const moved = smooth(span(t, jumps(2), jumps(2) + flight.seconds));
      stage.glow(
        flight.x * moved,
        centre.y + flight.y * moved,
        6,
        "#ff9a2a",
        0.24 * strike(t, turn, 4) + 0.09 * span(t, turn, turn + 0.1) * alpha,
      );
      dots(t);
      solid(stage, letters, hot, {
        motion: motion(t),
        // The failure screen slants its words this much.
        skew: 0.0875,
        shadow: { color: "#10060a", alpha: 0.55 },
        halo: { color: "#ff8a1a", alpha: 0.22 },
        sweep: passing(t, 1.66, 2.06, {
          path: [-9, 3],
          width: 0.8,
          strength: 0.7,
        }),
      });
      sparks(t);
      letters.forEach(({ x }, i) => {
        const along = (x - centre.x) * flight.size;
        puff(stage, t, jumps(i) + flight.seconds, {
          seed: 60 + i,
          count: 6,
          x: centre.x + flight.x + along,
          y: centre.y + flight.y - 1 + along * flight.tilt,
          width: 0.7,
          color: [0.86, 0.8, 0.7],
          alpha: 0.24,
          lasts: 0.35,
        });
      });
    };
  },
};
