import {
  accents,
  burst,
  close,
  confetti,
  glints,
  hit,
  passing,
} from "./effects.ts";
import {
  easeIn,
  easeOut,
  mix,
  overshoot,
  placeAbout,
  smooth,
  span,
  strike,
} from "./math.ts";
import { goldOnRoyal } from "./metal.ts";
import type { Motion, Scene } from "./stage.ts";

const seconds = 2.4;
// The beats of the roll that turn the five letters of アンコール to the front.
const calls = [0.11, 0.239, 0.364, 0.489, 0.614];
const parted = 0.985;
const [settled, , hopping] = accents;

/**
 * アンコールRUSH！ on the opening night. A blue curtain closes, a spotlight follows
 * アンコール across it, and the big hit parts it on RUSH！ and the stage behind.
 */
export const encore: Scene = {
  words: ["アンコール", "RUSH！"],
  seconds,
  pose: 1.62,
  shakes: [
    [0.1, 0.12],
    ...calls.map((at) => [at, 0.06, 14] as const),
    [hit, 0.4, 7],
    [close, 0.16],
  ],
  compose(stage) {
    const mainY = -1.4;
    const call = stage.line("アンコール", { em: 2.55, y: 0.35, gap: 0.03 });
    const main = stage.line("RUSH！", { em: 3.45, y: mainY, gap: 0.05 });
    const leave = (t: number) => easeIn(span(t, 2.12, 2.39));
    const parting = (t: number) => smooth(span(t, 2.2, 2.32)) * 0.5;

    function drapes(t: number) {
      const open =
        t < 0.16
          ? 1 - easeOut(span(t, 0, 0.13))
          : 1 - (1 - span(t, parted, 1.5)) ** 2;
      if (open >= 0.995) return;
      const x = t < 0.7 ? mix(-5.5, 0, smooth(span(t, 0.1, 0.6))) : 0;
      stage.curtain(open, { x, y: 0.4 });
      const lamps = span(t, 0.08, 0.2) * (1 - span(t, hit, 1.1));
      for (const side of [-1, 1])
        stage.beam(
          { x: 8 * side, y: 5.6, angle: -0.95 * side, spread: 0.16 },
          "#bcd6ff",
          0.15 * lamps,
        );
      stage.glow(x, 0.4, 3.6, "#bcd6ff", 0.07 * lamps);
    }
    function stageLights(t: number) {
      const here = 0.3 * (1 - leave(t));
      stage.glow(0, -0.6, 7.5, "#ffc65a", here * strike(t, hit, 1.2));
      const lamps = here * span(t, hit, 1.2);
      for (const side of [-1, 1])
        stage.beam(
          { x: 7.5 * side, y: 5.4, angle: -0.62 * side, spread: 0.2 },
          "#ffe9b0",
          lamps,
        );
    }

    function rush(t: number) {
      const out = leave(t);
      const scale =
        t < 1.12
          ? mix(0.25, 1.22, easeOut(span(t, parted, 1.12)))
          : mix(1.22, 1, smooth(span(t, 1.12, settled)));
      const group = placeAbout(0, mainY, { scale, z: out * 11 });
      stage.halo(main, {
        color: "#ff9a20",
        spread: [0.07, 0.14],
        group,
        alpha: 0.34 * (1 - out),
      });
      stage.letters(main, goldOnRoyal, {
        group,
        alpha: 1 - span(out, 0.4, 1),
        light: 1 + parting(t),
        white: 0.6 * strike(t, hit, 10) + parting(t),
        sweep:
          passing(t, settled, 1.55) ?? passing(t, close, 2.06, { width: 1.5 }),
      });
    }

    const hop = (t: number, at: number, lasts: number, height: number) => {
      const age = span(t, at, at + lasts);
      return height * 4 * age * (1 - age);
    };
    function called(t: number) {
      const out = leave(t);
      // Makes way for RUSH！ just before the curtain parts.
      const up = smooth(span(t, 0.84, hit));
      const shrink = mix(1, 0.78, up);
      const motion: Motion = ({ x }, i) => {
        const at = calls[i];
        if (t < at - 0.09) return undefined;
        const turned = overshoot(span(t, at - 0.09, at + 0.05), 2.4);
        return {
          x: x * (shrink - 1),
          y:
            1.95 * up +
            hop(t, at + 0.125, 0.1, 0.12) +
            hop(t, hopping + i * 0.02, 0.16, 0.24) +
            out * 7,
          swing: (1 - Math.min(1, turned)) * -1.5,
          scale: (0.6 + 0.4 * turned) * shrink,
          alpha: 1 - span(out, 0.4, 1),
        };
      };
      stage.shadow(call, {
        color: "#040c34",
        spread: [0.05, 0.13],
        alpha: 0.55 * (1 - span(t, 0.95, 1.1)),
        motion(letter, i) {
          const pose = motion(letter, i);
          return (
            pose && {
              ...pose,
              x: (pose.x ?? 0) + 0.12,
              y: (pose.y ?? 0) - 0.2,
            }
          );
        },
      });
      stage.letters(call, goldOnRoyal, {
        motion,
        light: 1 + parting(t),
        white: 0.4 * strike(t, hit, 10) + parting(t),
        sweep:
          passing(t, 0.66, 0.95, { width: 1 }) ??
          passing(t, 1.3, 1.62) ??
          passing(t, close, 2.06, { width: 1.5 }),
      });
    }

    function celebration(t: number) {
      stage.flash("#fff6e2", 0.62 * strike(t, hit, 14));
      if (t >= hit)
        stage.ring(
          { y: -1.2, radius: 1 + 20 * easeOut(span(t, hit, 1.6)), width: 1.2 },
          "#ffd88a",
          0.55 * (1 - span(t, hit, 1.5)),
        );
      confetti(stage, t, 1.02, {
        seed: 121,
        count: 110,
        y: 5.4,
        box: [15, 1],
        speed: [1, 6],
        fan: 1.6,
        fall: 4.2,
        size: [0.09, 0.18],
        colors: ["#ffd24a", "#fff0b0", "#8cc4ff", "#ffffff"],
        depth: 2.2,
        until: seconds,
      });
      burst(stage, t, hit, {
        seed: 122,
        count: 130,
        y: -1.4,
        box: [8, 2],
        speed: [7, 26],
        life: [0.35, 0.95],
      });
      burst(stage, t, close, {
        seed: 123,
        count: 90,
        kind: "dot",
        y: -1,
        box: [13, 4],
        speed: [4, 14],
        life: [0.3, 0.6],
        size: [0.08, 0.2],
        gravity: -2,
        twinkle: true,
      });
      glints(stage, t, [
        [-4.6, 1.2, 0.68, 1],
        [4.9, 1.2, 0.8, 1],
        [-6.4, -0.3, 1.3, 1.4],
        [6.7, -0.1, 1.49, 1.4],
        [0.6, -0.3, close, 1.5],
        [-3.8, 3.1, close + 0.05, 1.2],
      ]);
    }

    return (t) => {
      if (t >= parted) stageLights(t);
      drapes(t);
      if (t >= parted) rush(t);
      called(t);
      celebration(t);
    };
  },
};
