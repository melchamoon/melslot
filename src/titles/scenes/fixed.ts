import { burst, solid } from "../effects.ts";
import {
  easeOut,
  fullTurn,
  hue,
  rgb,
  scatter,
  span,
  strike,
  type Vec3,
} from "../math.ts";
import { face, gold, layer, rim, white } from "../metal.ts";
import { glancing, land, together } from "../motion.ts";
import type { Letter, Metal, Motion, Scene, Stage } from "../stage.ts";

const blows = [0.62, 0.86] as const;
const [first, second] = blows;
const rainbow: Metal = [
  face(["#3a3a48", "#a8a8bc", "#f2f2fa", "#ffffff", "#ffffff"], {
    bevel: 0.05,
    chamfer: 0.55,
    gradient: 0.55,
    highlight: 1.6,
    edge: 0.3,
    rainbow: 1,
  }),
  layer(white, {
    growth: 0.034,
    back: -0.2,
    bevel: 0.016,
    reflection: 0.9,
    gradient: 0.2,
    highlight: 1,
  }),
  layer(["#0c0414", "#240a38", "#48186a", "#9a5ac8", "#f0d8ff"], {
    growth: 0.078,
    front: -0.06,
    back: -0.32,
    bevel: 0.022,
    reflection: 0.9,
    highlight: 0.8,
  }),
  rim(gold, { growth: 0.106 }),
];
const sparks = [
  "#ff4d6b",
  "#ff9e26",
  "#ffe040",
  "#59d96b",
  "#40adff",
  "#b873ff",
];
const paper: readonly Vec3[] = [...sparks, "#ffffff"].map(rgb);

type Moving = readonly [line: readonly Letter[], motion: Motion];
const breath = (t: number) => 1 + 0.012 * Math.sin(t * 5) * span(t, 1.4, 1.8);
/** Rainbow letters. After a second they begin to shine, and never stop. */
function gleam(stage: Stage, t: number, lead: Moving, heavy: Moving) {
  const sweep = glancing(t, 1.3, 1.8, {
    path: [-9, 9],
    width: 0.9,
    strength: 0.8,
  });
  for (const [[line, motion], turn, alpha] of [
    [lead, 0, 0.55],
    [heavy, 0.3, 0.6],
  ] as const)
    solid(stage, line, rainbow, {
      motion,
      hue: t * 0.16 + turn,
      sweep,
      shadow: { color: "#3a1050", alpha },
    });
}
function twinkles(stage: Stage, t: number) {
  for (let i = 0; i < 26; i++) {
    const chance = (k: number) => scatter(32, i, k);
    const shine = Math.sin(t * (2.6 + 2 * chance(1)) + i * 2.1);
    stage.sprite({
      kind: "star",
      x: -7.6 + 15.2 * chance(2),
      y: -4 + 3.2 * chance(3),
      z: 0.8,
      size: 0.24 + 0.36 * chance(4),
      color: hue(chance(5), 0.25),
      alpha: Math.max(0, shine) * span(t, 1, 1.4),
      roll: 0.12,
    });
  }
}
function falling(stage: Stage, t: number) {
  for (let i = 0; i < 34; i++) {
    const chance = (k: number) => scatter(8, i, k);
    const since = t - 1.2 - 1.5 * chance(2);
    if (since < 0) continue;
    const rounds = since / (2.2 + 1.6 * chance(1));
    const fallen = rounds % 1;
    const start = scatter(8, i + Math.floor(rounds) * 31, 3);
    const flip = Math.sin(t * (6 + 5 * chance(4)) + i);
    stage.sprite({
      kind: "paper",
      x: -8.6 + 17.2 * start + Math.sin(fallen * 8 + i) * 0.4,
      y: 4.9 - 9.8 * fallen,
      z: 0.9,
      size: 0.16 + 0.1 * chance(5),
      color: paper[i % paper.length],
      alpha: 0.95,
      roll: t * 3 * (chance(6) - 0.5) + i,
      wide: 0.9,
      high: 0.18 + 0.5 * Math.abs(flip),
      shade: 0.72 + 0.28 * Math.abs(flip),
      detail: 9,
    });
  }
}

type Words = {
  /** Slides in letter by letter before the blows. */
  lead: readonly Letter[];
  /** Each blow drives in one part. */
  driven: readonly [readonly Letter[], readonly Letter[]];
};
/** A rare win. Two blows drive in its weight, and it rings on. */
const fixed = (words: string, set: (stage: Stage) => Words): Scene => ({
  letters: { dela: words },
  seconds: Infinity,
  pose: 3,
  shakes: [
    [first, 0.24],
    [second, 0.32, 8],
  ],
  compose(stage) {
    const { lead, driven } = set(stage);
    const heavy = driven.flat();
    const isLast = (i: number) => i >= driven[0].length;
    const middles = driven.map(
      (part) => (part[0].x + part[part.length - 1].x) / 2,
    );
    const ground = -2.6;

    function letters(t: number) {
      // Each blow kicks the letters next to it.
      const beside: Motion = (_, i) =>
        together(
          land(t, 0.16 + i * 0.05, {
            from: "left",
            distance: 12,
            lasts: 0.14,
            shock: 0.08,
          }),
          {
            x: -0.18 * strike(t, first, 8) - 0.14 * strike(t, second, 8),
            y:
              0.22 * strike(t, first + i * 0.015, 9) +
              0.3 * strike(t, second + i * 0.015, 9),
          },
        );
      const hammered: Motion = (_, i) => {
        const kicked = isLast(i) ? 0 : 1;
        return together(
          land(t, isLast(i) ? second : first, {
            from: "front",
            distance: 14,
            lasts: 0.16,
            shock: 0.5,
          }),
          {
            x: -0.1 * strike(t, second, 8) * kicked,
            y: 0.16 * strike(t, second + 0.02, 9) * kicked,
            scale: breath(t),
          },
        );
      };
      gleam(stage, t, [lead, beside], [heavy, hammered]);
    }

    // Cracks of colored light run out from the blow.
    function cracks(t: number) {
      for (const [n, at] of blows.entries()) {
        const since = t - at;
        if (since <= 0 || since > 0.6) continue;
        for (let i = 0; i < 9; i++) {
          const chance = (k: number) => scatter(6, i, k);
          const angle = (i / 9) * fullTurn + at * 5 + 0.4 * chance(1);
          const length = (2.6 + 3 * chance(2)) * easeOut(span(since, 0, 0.09));
          const path = Array.from({ length: 8 }, (_, k): Vec3 => {
            const far = length * (k / 7);
            const jag = (seed: number) =>
              k ? (chance(k + seed) - 0.5) * 0.35 : 0;
            return [
              middles[n] + Math.cos(angle) * far + jag(5),
              ground + Math.sin(angle) * far * 0.8 + jag(15),
              -0.8,
            ];
          });
          const alpha = 1 - span(since, 0.3, 0.6);
          for (const [width, color] of [
            [0.11, [1, 1, 1]],
            [0.05, hue(i / 9, 0.75)],
          ] as const)
            stage.ribbon(path, {
              kind: "solid",
              width: (along) => width * (1 - along),
              color,
              alpha,
            });
        }
      }
    }
    function impacts(t: number) {
      for (const [n, at] of blows.entries()) {
        const x = middles[n];
        const since = t - at;
        if (since < 0) continue;
        sparks.forEach((color, k) =>
          burst(stage, t, at, {
            seed: 20 + k + n * 9,
            count: 13,
            kind: k % 2 ? "star" : "streak",
            x,
            y: ground,
            speed: [6, 20],
            life: [0.35, 0.9],
            size: [0.08, 0.2],
            colors: [color, "#ffffff"],
            gravity: -8,
          }),
        );
        const left = 1 - span(since, 0, 0.42);
        [sparks[0], sparks[2], sparks[3], sparks[4]].forEach((color, k) =>
          stage.ring(
            { x, y: ground, radius: 2 + since * (21 - k * 2.6), width: 0.16 },
            color,
            0.42 * left,
          ),
        );
        stage.speedLines(
          { x, y: ground, radius: 4 + since * 6, seed: Math.floor(t * 30) },
          "#ffffff",
          0.4 * left,
        );
      }
      stage.flash("#ffffff", t < second ? 0 : 0.2 * (1 - span(t, 0.86, 0.96)));
    }

    return (t) => {
      cracks(t);
      letters(t);
      impacts(t);
      twinkles(stage, t);
      falling(stage, t);
    };
  },
});

/** Every letter is in place from the first frame, already shining. */
export const bonusFixed: Scene = {
  letters: { dela: "ボーナス確定" },
  seconds: Infinity,
  pose: 3,
  shakes: [],
  compose(stage) {
    const lead = stage.line("ボーナス", {
      width: 8.1,
      largest: 2.1,
      x: -3.55,
      y: -2.75,
      gap: -0.01,
    });
    const heavy = stage.line("確定", {
      width: 6.4,
      largest: 3.05,
      x: 4.05,
      y: -2.5,
      gap: -0.02,
    });
    return (since) => {
      const t = since + 1;
      gleam(
        stage,
        t,
        [lead, () => ({})],
        [heavy, () => ({ scale: breath(t) })],
      );
      twinkles(stage, t);
      falling(stage, t);
    };
  },
};
export const rushFixed = fixed("上位ライブRUSH確定", (stage) => {
  const [sure, sealed] = stage.line("確定", {
    width: 4.6,
    largest: 2.4,
    x: 5.25,
    y: -2.6,
    gap: -0.02,
  });
  return {
    lead: stage.line("上位ライブRUSH", {
      width: 10.2,
      largest: 1.7,
      x: -2.55,
      y: -2.75,
      gap: -0.01,
    }),
    driven: [[sure], [sealed]],
  };
});
export const driveFixed = fixed("DUALDRIVE", (stage) => ({
  lead: [],
  driven: [
    stage.line("DUAL", { width: 6.6, largest: 2.6, x: -4, y: -2.55 }),
    stage.line("DRIVE", { width: 7.4, largest: 2.6, x: 3.75, y: -2.55 }),
  ],
}));
