import { burst, gather, glints } from "../effects.ts";
import {
  easeIn,
  easeOut,
  mix,
  placeAbout,
  smooth,
  span,
  strike,
  wander,
} from "../math.ts";
import { goldOnCrimson } from "../metal.ts";
import { leaving, passing } from "../motion.ts";
import type { Scene } from "../stage.ts";
import { accents, close, hit } from "./fanfare.ts";

const ember = "#ff7a10";
const seconds = 2.2;
const exit = seconds - 0.26;
// The beats of the roll that stamp ライブ in, one letter each.
const stamps = [0.11, 0.239, 0.364];
// RUSH！ sits in its place by the first accent after the hit.
const [seated] = accents;
const light = (t: number) =>
  passing(t, 1.36, 1.74, { width: 0.9 }) ??
  passing(t, 1.74, 2, { width: 1.6, strength: 1.2 });

/**
 * ライブRUSH！ pressed out of gold. ライブ is stamped in on the roll while sparks
 * gather below it. RUSH！ comes down on them red-hot with the big hit, and the
 * metal cools as the light runs across it.
 */
export const live: Scene = {
  letters: { dela: "ライブRUSH！" },
  seconds,
  pose: 1.62,
  shakes: [
    [stamps[0], 0.1],
    [stamps[1], 0.12],
    [stamps[2], 0.15],
    [hit, 0.46, 7],
    [seated, 0.2],
    [close, 0.18],
  ],
  compose(stage) {
    const skew = 0.13;
    const pressY = -1.36;
    const top = stage.line("ライブ", { em: 2.35, x: -3.35, y: 1.78 });
    const main = stage.line("RUSH！", { em: 3.4, y: pressY, gap: 0.05 });

    function furnace(t: number) {
      const warmth = span(t, 0.1, 0.7) * (1 - span(t, exit, seconds));
      stage.glow(0, -0.9, 7.5, "#ff7a12", 0.2 * warmth);
      gather(stage, t, {
        y: -1.3,
        count: 170,
        from: 0.4,
        to: hit,
        radius: [7, 12],
        colors: ["#ffd76a", "#fff2c0", "#ff9d2e"],
      });
      if (t < hit) {
        const core = 0.75 * easeIn(span(t, 0.45, hit));
        stage.glow(0, -1.3, 0.8 + 3.4 * span(t, 0.5, hit), "#ffdc8a", core);
        return;
      }
      stage.ring(
        { y: -1.3, radius: 1 + 24 * easeOut(span(t, hit, 1.7)), width: 1.1 },
        "#ffc65a",
        0.75 * (1 - span(t, hit, 1.6)),
      );
      stage.flash("#fffaf0", 0.72 * strike(t, hit, 19));
      if (t < close) return;
      const radius = 2 + 14 * easeOut(span(t, close, seconds));
      const fading = 1 - span(t, close, seconds - 0.05);
      stage.ring({ y: -0.4, radius, width: 0.9 }, "#ffe39a", 0.5 * fading);
    }

    function stamped(t: number) {
      const { z, alpha, white } = leaving(t, exit, seconds);
      stamps.forEach((at, i) =>
        burst(stage, t, at, {
          seed: 20 + i,
          count: 34,
          x: top[i].x,
          y: top[i].y - 0.7,
          speed: [4, 13],
          life: [0.2, 0.5],
        }),
      );
      stage.halo(top, {
        color: ember,
        spread: [0.07, 0.13],
        skew,
        alpha: 0.35 * alpha,
        motion: (_, i) => (t < stamps[i] ? undefined : { z }),
      });
      // The letters shiver harder and harder until the press comes down.
      const shiver = t > 0.5 && t < hit ? 0.05 * span(t, 0.5, hit) : 0;
      stage.letters(top, goldOnCrimson, {
        skew,
        sweep: light(t),
        light: 1 + 0.7 * white,
        motion(_, i) {
          const at = stamps[i];
          if (t < at - 0.13) return undefined;
          const fall = easeIn(span(t, at - 0.13, at));
          const since = Math.max(0, t - at);
          const bounce = 1.3 * Math.exp(-since * 13) * Math.sin(since * 42);
          return {
            x: wander(t * 40 + i * 7) * shiver,
            y: wander(t * 43 + i * 5) * shiver,
            z: (1 - fall) * 12.5 + bounce + z,
            roll: (1 - fall) * (0.7 - 0.5 * i),
            alpha: Math.min(1, fall * 4) * alpha,
            heat: 0.85 * strike(t, at, 9) + 0.4 * strike(t, hit, 8),
            white: 0.5 * white,
          };
        },
      });
    }

    function pressed(t: number) {
      const { z, alpha, white } = leaving(t, exit, seconds);
      const fall = easeIn(span(t, 0.84, hit));
      const settled = mix(1.42, 1, smooth(span(t, 1.1, seated)));
      const scale = settled * (1 - 0.05 * strike(t, seated, 12));
      const group = placeAbout(0, pressY, {
        scale,
        y: (scale - 1) * 1.5,
        z: (1 - fall) * 14.5 + z,
        pitch: (1 - fall) * -0.8,
      });
      stage.halo(main, {
        color: ember,
        spread: [0.08, 0.15],
        group,
        skew,
        alpha: 0.38 * alpha * Math.min(1, fall * 2),
      });
      stage.letters(main, goldOnCrimson, {
        group,
        skew,
        heat: t < hit ? 0.62 : 0.84 * (1 - span(t, 1.06, 1.4)),
        white: 0.5 * white,
        light: 1 + 0.7 * white,
        alpha: Math.min(1, fall * 3) * alpha,
        sweep: light(t),
      });
      stage.rush(-1.3, 0.22 * (1 - span(t, hit, 1.04)));
    }

    function sparks(t: number) {
      burst(stage, t, hit, {
        seed: 1,
        count: 150,
        y: -1.3,
        box: [12, 1.6],
        speed: [10, 36],
        life: [0.3, 0.9],
        size: [0.05, 0.14],
        stretch: 1.25,
      });
      burst(stage, t, seated, {
        seed: 2,
        count: 70,
        y: -2.4,
        box: [13, 0.5],
        angle: Math.PI / 2,
        fan: 2.6,
        speed: [5, 16],
        life: [0.25, 0.6],
      });
      burst(stage, t, close, {
        seed: 3,
        count: 120,
        kind: "dot",
        y: -0.4,
        box: [13, 4],
        speed: [4, 15],
        life: [0.25, 0.42],
        size: [0.08, 0.24],
        colors: ["#fff0b8", "#ffc84a"],
        gravity: -1,
        twinkle: true,
      });
      glints(stage, t, [
        [-6.9, -0.15, 1.42, 1.2],
        [-1.2, 2.5, 1.5, 1],
        [6.7, 0.1, 1.62, 1.3],
        [-5.9, 2.7, close, 1.3],
        [1.9, -0.2, close + 0.02, 1.5],
        [6.9, -2.3, close + 0.05, 1.1],
        [-3.4, -2.6, close + 0.04, 1],
      ]);
    }

    return (t) => {
      furnace(t);
      stamped(t);
      if (t > 0.84) pressed(t);
      sparks(t);
      if (t > exit) stage.rush(-0.5, 0.16 * span(t, exit, seconds));
    };
  },
};
