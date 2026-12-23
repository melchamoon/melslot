import { burst, glints, solid } from "../effects.ts";
import { scatter, smooth, span, strike } from "../math.ts";
import { face, gold, plate, rim, type Colors } from "../metal.ts";
import { leaving, passing } from "../motion.ts";
import type { Letter, Metal, Motion, Scene } from "../stage.ts";

const blood: Colors = ["#1a0204", "#4a0610", "#8c0f1c", "#e04a3a", "#ffc0a0"];
const flame: Colors = ["#3a0206", "#a00a14", "#f0301c", "#ff9a5a", "#fff4e0"];
const bronze: Colors = ["#1a0a02", "#3a1a04", "#7a4208", "#e8a028", "#fff0b0"];
const cut = { bevel: 0.05, chamfer: 0.7, highlight: 1.3, edge: 0.2 };
const goldLetters: Metal = [
  face(gold, { ...cut, gradient: 0.8 }),
  plate(blood, { growth: 0.055 }),
  rim(gold),
];
const redLetters: Metal = [
  face(flame, cut),
  plate(bronze, { growth: 0.055 }),
  rim(gold),
];

type Point = readonly [x: number, y: number];
type Layout = { size: number; bonus: Point; start: Point };
type Song = {
  /** One beat of the music that starts with the lever, in seconds. */
  beat: number;
  exit: number;
  seconds: number;
};
/**
 * BONUS and START fly in red-hot from both sides, crash into each other on the
 * first beat, and cool down to gold and red.
 */
const bonusStart = (
  { beat, exit, seconds }: Song,
  { size, bonus, start }: Layout,
): Scene => {
  const crash = beat;
  const beats = [2 * beat, 3 * beat];
  // Where the words meet.
  const meet = (bonus[1] + start[1]) / 2;
  return {
    letters: { dela: "BONUSTAR" },
    seconds,
    pose: 1.42,
    shakes: [[crash, 0.3, 8], ...beats.map((at) => [at, 0.1, 12] as const)],
    compose(stage) {
      const type = { width: 10.6 * size, largest: 2.5 * size, gap: 0.02 };
      const left = stage.line("BONUS", { ...type, x: bonus[0], y: bonus[1] });
      const right = stage.line("START", { ...type, x: start[0], y: start[1] });
      const middle = meet + 0.33 * size;

      function word(
        t: number,
        {
          side,
          line,
          metal,
          halo,
        }: {
          side: 1 | -1;
          line: readonly Letter[];
          metal: Metal;
          halo: string;
        },
      ) {
        const near = span(t, 0, crash) ** 2;
        const hot = 1 - smooth(span(t, crash + 0.05, crash + 0.75));
        const recoil = 0.55 * strike(t, crash, 9) * Math.cos((t - crash) * 26);
        const swell = beats.reduce((sum, at) => sum + strike(t, at, 9), 0);
        const out = leaving(t, exit, seconds);
        const motion: Motion = () => ({
          x: side * ((1 - near) * 15 + recoil),
          z: out.z,
          roll: side * 0.05 * (1 - near),
          scale: 1 + 0.045 * swell,
          white: 0.5 * out.white,
          alpha: out.alpha,
        });
        solid(stage, line, metal, {
          motion,
          heat: 0.75 * hot,
          shadow: { color: "#0a0008", alpha: 0.6 },
          halo: { color: halo, alpha: 0.32 * hot + 0.1 },
          sweep: passing(t, beats[1], beats[1] + 0.4, {
            width: 1,
            strength: 0.7,
          }),
        });
      }

      // Haze behind the words while they fly.
      function trails(t: number) {
        const near = span(t, 0, crash) ** 2;
        for (const [side, y, color] of [
          [-1, bonus[1], [1, 0.6, 0.2]],
          [1, start[1], [1, 0.3, 0.15]],
        ] as const)
          for (let i = 0; i < 9; i++) {
            const behind = (1 - near) * 15 + 3 + 2 * scatter(1, i, 2);
            const height = y + (scatter(1, i, 1) - 0.5) * 1.8;
            stage.ribbon(
              Array.from(
                { length: 11 },
                (_, j) => [side * (behind + j * 0.9), height, 0] as const,
              ),
              {
                kind: "haze",
                width: (along) => 0.16 * (1 - along),
                color,
                alpha: 0.6 * near,
              },
            );
          }
      }

      function impact(t: number) {
        const since = t - crash;
        if (since < 0) return;
        const out = leaving(t, exit, seconds);
        const warmth = 0.16 * strike(t, crash, 2.4) + 0.08 * out.alpha;
        stage.glow(0, meet, 8, "#ff6a18", warmth);
        stage.speedLines(
          { y: middle, radius: 4.6 + since * 5, seed: Math.floor(t * 30) },
          "#ffd890",
          0.55 * (1 - span(since, 0, 0.5)),
        );
      }
      function shockwave(t: number) {
        const since = t - crash;
        if (since < 0) return;
        burst(stage, t, crash, {
          seed: 3,
          count: 150,
          y: middle,
          speed: [6, 24],
          life: [0.4, 1],
          size: [0.05, 0.14],
          colors: ["#fff3b0", "#ffb03a", "#ff5a1a"],
          gravity: -9,
        });
        // Drops of the metal that was still soft.
        burst(stage, t, crash, {
          seed: 4,
          count: 36,
          kind: "splash",
          y: middle,
          speed: [3, 12],
          life: [0.6, 1.2],
          size: [0.1, 0.22],
          colors: ["#ff8a2a", "#ffd070"],
          gravity: -16,
        });
        stage.ring(
          { y: middle, radius: 0.5 + since * 26, width: 0.5 },
          "#ffe0a0",
          0.9 * (1 - span(since, 0, 0.4)),
        );
        if (since > 0.05)
          stage.ring(
            { y: middle, radius: (since - 0.05) * 18, width: 0.25 },
            "#ff8a4a",
            0.7 * (1 - span(since, 0, 0.5)),
          );
        stage.flash("#ffe2b0", 0.2 * (1 - span(since, 0, 0.16)));
      }

      return (t) => {
        impact(t);
        if (t < crash) trails(t);
        word(t, { side: 1, line: right, metal: redLetters, halo: "#ff4418" });
        word(t, { side: -1, line: left, metal: goldLetters, halo: "#ff8a20" });
        shockwave(t);
        glints(
          stage,
          t,
          (
            [
              [bonus, -4.05, 0.78, 0.95, 0.9],
              [start, 4.25, 0.78, 1.18, 0.9],
              [bonus, 2.65, 0.68, 1.5, 0.8],
              [start, -4.15, -0.22, 1.66, 0.7],
            ] as const
          ).map(
            ([middleOf, x, y, at, s]) =>
              [middleOf[0] + x * size, middleOf[1] + y * size, at, s] as const,
          ),
        );
      };
    },
  };
};

const seven = { beat: 0.387, exit: 2, seconds: 2.3 };
const big = { beat: 0.5, exit: 2, seconds: 2.3 };
const prologue = { beat: 0.414, exit: 2.1, seconds: 2.4 };

const stacked: Layout = {
  size: 1,
  bonus: [-1.15, -0.78],
  start: [1.15, -2.88],
};
export const sevenStart = bonusStart(seven, stacked);
export const bigStart = bonusStart(big, stacked);
// Two faces fill this picture, so the words are smaller and lower.
export const prologueStart = bonusStart(prologue, {
  size: 0.92,
  bonus: [-1.06, -1.34],
  start: [1.06, -3.27],
});

// The stop order takes the lower half. One line fits between it and the faces.
const row: Layout = { size: 0.68, bonus: [-3.72, -0.38], start: [3.72, -0.38] };
export const sevenRow = bonusStart(seven, row);
export const bigRow = bonusStart(big, row);
export const prologueRow = bonusStart(prologue, row);
