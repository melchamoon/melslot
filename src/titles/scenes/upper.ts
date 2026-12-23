import { burst, confetti, gather, glints } from "../effects.ts";
import {
  easeIn,
  easeOut,
  fullTurn,
  hue,
  mix,
  smooth,
  span,
  strike,
  wander,
} from "../math.ts";
import { goldOnCrimson, rainbowFoil } from "../metal.ts";
import { leaving, passing } from "../motion.ts";
import type { Letter, Motion, Pose, Scene } from "../stage.ts";
import { accents, close, hit, roll } from "./fanfare.ts";

const seconds = 3;
const exit = seconds - 0.28;
const amber = "#ffb03a";
const party = ["#ff7ab0", "#ffe07a", "#7affc0", "#7ac8ff", "#c89aff"];
// Eight beats stamp the plain title, and the rest rattle it.
const stamps = roll.slice(0, 8);
const rattles = roll.slice(8);
// 超 is out of the way by the first accent. ライブ, RUSH and ！ land on the rest.
const [cleared, topLands, mainLands, markLands] = accents;

/** Swells at a moment and swings back to its size. */
const settle = (t: number, at: number, by: number, decay: number) =>
  t < at
    ? 1
    : 1 + by * Math.exp((at - t) * decay) * Math.cos((t - at) * 4 * fullTurn);
/** Thrown down from the glass to land at a moment. */
function slam(
  t: number,
  at: number,
  { lasts, height, white }: { lasts: number; height: number; white: number },
) {
  if (t < at - lasts) return undefined;
  const fall = easeIn(span(t, at - lasts, at));
  const since = Math.max(0, t - at);
  const bounce = 0.9 * Math.exp(-since * 13) * Math.sin(since * 42);
  return {
    z: (1 - fall) * height + bounce,
    alpha: Math.min(1, fall * 3),
    white: white * strike(t, at, 11),
  };
}

/**
 * 超ライブRUSH！ in rainbow foil. The roll stamps a gold ライブRUSH！ that collapses
 * into the middle. 超 lands there with the big hit, moves aside, and the other
 * letters slam in next to it on the accents.
 */
export const upper: Scene = {
  letters: { dela: "超ライブRUSH！" },
  seconds,
  pose: 2.18,
  shakes: [
    ...stamps.map((at) => [at, 0.08, 14] as const),
    ...rattles.map((at) => [at, 0.05, 14] as const),
    [hit, 0.56, 6.5],
    [cleared, 0.2],
    [topLands, 0.14],
    [mainLands, 0.24],
    [close, 0.26, 7],
  ],
  compose(stage) {
    const plain = stage.line("ライブRUSH！", {
      width: 14.6,
      y: 0.1,
      gap: 0.03,
    });
    const crown = stage.line("超", { em: 5.7, x: -4.75, y: 0.1 });
    const top = stage.line("ライブ", {
      width: 9.1,
      x: 2.8,
      y: 1.72,
      gap: 0.03,
    });
    const main = stage.line("RUSH！", { width: 9.5, x: 2.75, y: -1.42 });

    function aurora(t: number) {
      const strength = span(t, hit, 1.12) * (1 - span(t, exit, 2.95));
      const pulse = 0.13 + 0.22 * strike(t, hit, 3) + 0.2 * strike(t, close, 3);
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * fullTurn + t * 0.9;
        const [x, y] = [Math.cos(angle) * 6.4, Math.sin(angle) * 3.5];
        const color = hue(i / 6 + t * 0.12, 0.8);
        stage.glow(x, y, 4.4, color, pulse * strength);
      }
    }

    function collapsing(t: number) {
      const pull = easeIn(span(t, 0.8, hit));
      const rattle = Math.max(...rattles.map((at) => strike(t, at, 16)));
      gather(stage, t, {
        y: 0.1,
        count: 150,
        from: 0.5,
        to: hit,
        radius: [7, 12],
        colors: party,
      });
      stamps.forEach((at, i) =>
        burst(stage, t, at, {
          seed: 200 + i,
          count: 18,
          x: plain[i].x,
          y: -0.5,
          speed: [4, 13],
          life: [0.18, 0.42],
        }),
      );
      stage.letters(plain, goldOnCrimson, {
        motion({ x }, i) {
          const landed = slam(t, stamps[i], {
            lasts: 0.09,
            height: 11,
            white: 0,
          });
          if (!landed) return undefined;
          return {
            x: -x * pull * 0.85,
            y: wander(t * 40 + i * 5) * 0.06 * span(t, 0.5, 0.95),
            z: landed.z + rattle * 0.9 * (i % 2 ? 1 : -0.4),
            roll: pull * (i - 3.5) * -0.16,
            scale: 1 - 0.5 * pull,
            alpha: landed.alpha * (1 - span(t, 0.94, 0.99)),
            heat: 0.8 * strike(t, stamps[i], 10),
            white: pull * 0.7,
          };
        },
      });
      const core = 0.7 * easeIn(span(t, 0.55, hit));
      stage.glow(0, 0.1, 0.8 + 3.2 * span(t, 0.6, hit), "#fff0d0", core);
    }

    function shockwaves(t: number) {
      stage.flash("#ffffff", 0.72 * strike(t, hit, 17));
      ["#ff5a8a", "#ffd84a", "#5ae0ff"].forEach((color, i) => {
        const at = hit + i * 0.05;
        const radius = 1 + 22 * easeOut(span(t, at, at + 0.7));
        const alpha = 0.55 * (1 - span(t, at, at + 0.6));
        stage.ring({ y: 0, radius, width: 0.9 }, color, alpha);
      });
      if (t < close) return;
      ["#ff7ab8", "#ffe07a", "#7ae0ff"].forEach((color, i) => {
        const late = i * 0.05;
        const radius = 2 + 16 * easeOut(span(t, close + late, 2.3 + late));
        const alpha = 0.42 * (1 - span(t, close + late, 2.2 + late));
        stage.ring({ y: 0, radius, width: 0.8 }, color, alpha);
      });
    }

    const foil = (
      line: readonly Letter[],
      t: number,
      look: { white?: number; motion: Motion },
    ) =>
      stage.letters(line, rainbowFoil, {
        ...look,
        hue: t * 0.42,
        sweep:
          passing(t, close, 2.1, { width: 1.6, strength: 1.1 }) ??
          passing(t, 2.25, 2.62, { strength: 0.9 }),
      });
    function crowned(t: number) {
      const out = leaving(t, exit, seconds);
      const fall = easeIn(span(t, 0.86, hit));
      const aside = smooth(span(t, 1.1, cleared));
      const swell =
        t < 1.1 ? settle(t, hit, 0.05, 9) : settle(t, cleared, 0.07, 12);
      const motion: Motion = ({ x, y }) => ({
        x: -x * (1 - aside),
        y: -y * (1 - aside),
        z: (1 - fall) * 14.4 + out.z,
        roll: (1 - fall) * 0.35,
        scale: mix(1.78, 1, aside) * swell,
        alpha: Math.min(1, fall * 2.5) * out.alpha,
      });
      stage.halo(crown, {
        color: amber,
        spread: [0.05, 0.12],
        alpha: 0.3,
        motion,
      });
      foil(crown, t, {
        white:
          t < hit
            ? 0.95 * (1 - fall)
            : 0.5 * strike(t, hit, 12) + 0.7 * out.white,
        motion,
      });
      stage.rush(0, 0.2 * (1 - span(t, hit, 1.03)));
      burst(stage, t, hit, {
        seed: 212,
        count: 170,
        box: [5, 4],
        speed: [10, 34],
        life: [0.35, 0.95],
        size: [0.05, 0.14],
        colors: [
          "#ffffff",
          "#ff8ab8",
          "#ffe07a",
          "#8affc8",
          "#8ad0ff",
          "#c8a0ff",
        ],
      });
    }
    function joined(t: number) {
      const out = leaving(t, exit, seconds);
      const landing = (at: number): Pose | undefined => {
        const pose = slam(t, at, { lasts: 0.12, height: 9, white: 0.3 });
        return (
          pose && {
            z: pose.z + out.z,
            alpha: pose.alpha * out.alpha,
            white: pose.white + 0.7 * out.white,
          }
        );
      };
      const topMotion = () => landing(topLands);
      const mainMotion: Motion = (_, i) =>
        landing(i < 4 ? mainLands : markLands);
      const halo = { color: amber, spread: [0.06, 0.13], alpha: 0.28 } as const;
      stage.halo(top, { ...halo, motion: topMotion });
      stage.halo(main, { ...halo, motion: mainMotion });
      foil(top, t, { motion: topMotion });
      foil(main, t, { motion: mainMotion });
      burst(stage, t, topLands, {
        seed: 213,
        count: 60,
        x: 2.8,
        y: 0.6,
        box: [8, 0.6],
        speed: [5, 18],
        life: [0.25, 0.6],
      });
      burst(stage, t, mainLands, {
        seed: 214,
        count: 80,
        x: 2.8,
        y: -2.4,
        box: [8, 0.6],
        speed: [6, 20],
        life: [0.25, 0.65],
      });
    }

    function finale(t: number) {
      burst(stage, t, close, {
        seed: 215,
        count: 110,
        kind: "star",
        box: [14, 5],
        speed: [4, 15],
        life: [0.35, 0.8],
        size: [0.12, 0.42],
        colors: ["#ffffff", "#ffe0a0", "#ffb0dc", "#b0e8ff"],
        gravity: -1,
        twinkle: true,
      });
      glints(stage, t, [
        [-7, 2.3, 1.3, 1.2],
        [6.9, 2.6, 1.55, 1.1],
        [-2.6, -2, close, 1.3],
        [6.8, -0.6, close + 0.04, 1.3],
        [-6.8, 2.2, 2.2, 1.1],
        [1.4, 2.6, 2.34, 1.1],
        [6.9, -0.6, 2.46, 1.2],
      ]);
      if (t > exit) stage.rush(0, 0.14 * span(t, exit, seconds));
    }

    return (t) => {
      aurora(t);
      if (t < 1.02) collapsing(t);
      if (t >= hit) shockwaves(t);
      confetti(stage, t, close, {
        seed: 211,
        count: 90,
        y: 5.2,
        box: [16, 1],
        speed: [1, 5],
        fan: 1.4,
        fall: 3.6,
        size: [0.1, 0.2],
        colors: [
          "#ff5a8a",
          "#ffd23a",
          "#5ae0a0",
          "#5ac0ff",
          "#b88aff",
          "#ffffff",
        ],
        depth: 1,
        until: seconds,
      });
      if (t > 0.86) {
        crowned(t);
        joined(t);
      }
      finale(t);
    };
  },
};
