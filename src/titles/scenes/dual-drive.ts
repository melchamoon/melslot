import { driveEntryDuration, driveStrike } from "../../guide-timing.ts";
import { burst, confetti, gather, glints, solid } from "../effects.ts";
import { bolt } from "../lightning.ts";
import {
  easeIn,
  easeOut,
  fullTurn,
  mix,
  place,
  scatter,
  span,
  strike,
  type Vec3,
} from "../math.ts";
import { face, layer, plate, white, type Colors } from "../metal.ts";
import { glancing, together } from "../motion.ts";
import type { Metal, Motion, Pose, Scene } from "../stage.ts";

// Lightning strikes every letter, both words clash, and golden lightning wakes
// them a second time.
const upperStrikes = [0.1, 0.18, 0.26, 0.34] as const;
const lowerStrikes = [0.42, 0.48, 0.54, 0.6, 0.66] as const;
const clash = 0.95;
const awakening = 1.55;
const echo = 2.08;
/** The letters take off as soon as the first game may begin. */
const exit = (driveEntryDuration - driveStrike) / 1000 + 0.01;
const seconds = 3.3;
const forged = clash + 0.08;

/** The blows every letter feels, and what each does to them. */
const blows = [
  { at: clash, swell: 0.3, white: 0.26, surge: 1, settles: 4.5, lasts: 0.42 },
  {
    at: awakening,
    swell: 0.16,
    white: 0.28,
    surge: 0.8,
    settles: 6.5,
    lasts: 0.3,
  },
  { at: echo, swell: 0.04, white: 0.07, surge: 0.3, settles: 6.5, lasts: 0.26 },
  { at: exit, swell: 0, white: 0, surge: 0.3, settles: 6.5, lasts: 0.26 },
];
const surge = (t: number) =>
  blows.reduce((sum, b) => sum + b.surge * strike(t, b.at, b.settles), 0);

const red: Colors = ["#4a0006", "#c00814", "#ff2e22", "#ff9068", "#fff0e4"];
const blue: Colors = ["#020c4a", "#0838c8", "#1a86ff", "#7ad8ff", "#eefaff"];
const darkRed: Colors = ["#0c0004", "#2a0008", "#5a0410", "#c03a3a", "#ffc8c0"];
const darkBlue: Colors = [
  "#00020e",
  "#020a30",
  "#0a2070",
  "#3a70d8",
  "#c8e4ff",
];
const gold: Colors = ["#4a1c02", "#b8660a", "#f8b024", "#ffe484", "#fffbe8"];
const iron = (glow: Colors): Metal => [
  face(["#050508", "#12131c", "#262a38", "#5a6276", "#c8d0e0"], {
    chamfer: 0.5,
    gradient: 0.4,
    edge: 0.2,
  }),
  layer(glow, {
    growth: 0.05,
    front: 0.02,
    back: -0.2,
    bevel: 0.014,
    reflection: 0.2,
    highlight: 0.6,
    glow: 0.5,
  }),
];
const steel = (colors: Colors, dark: Colors): Metal => [
  face(colors, { chamfer: 0.55, gradient: 0.7, highlight: 1.6, edge: 0.35 }),
  plate(white, { growth: 0.04, bevel: 0.014, highlight: 1.2 }),
  layer(dark, {
    growth: 0.078,
    front: -0.08,
    back: -0.38,
    bevel: 0.022,
    reflection: 0.9,
    highlight: 1,
  }),
];
const gilded = (colors: Colors, dark: Colors): Metal => [
  face(colors, { bevel: 0.05, chamfer: 0.6, highlight: 1.9, edge: 0.4 }),
  layer(gold, {
    growth: 0.05,
    front: 0.05,
    back: -0.2,
    bevel: 0.026,
    chamfer: 0.5,
    highlight: 1.9,
  }),
  layer(dark, {
    growth: 0.088,
    front: -0.06,
    back: -0.44,
    bevel: 0.024,
    reflection: 0.9,
  }),
];

const redLight: Vec3 = [1, 0.4, 0.3];
const blueLight: Vec3 = [0.4, 0.7, 1];
const goldLight: Vec3 = [1, 0.78, 0.32];
const sideLight = (x: number) => (x < 0 ? redLight : blueLight);
const goldSparks = ["#fff6cc", "#ffd45a", "#ffa21e"];

/** The rank above every other bonus: DUAL DRIVE. */
export const dualDrive: Scene = {
  letters: { dela: "DUALRIVE" },
  seconds,
  pose: 2,
  shakes: [
    ...[...upperStrikes, ...lowerStrikes].map((at) => [at, 0.09, 14] as const),
    [clash, 0.44, 6.5],
    [awakening, 0.36, 7],
    [echo, 0.14, 10],
    [exit, 0.36, 7],
  ],
  compose(stage) {
    const words = [
      {
        line: stage.line("DUAL", {
          width: 13.2,
          largest: 4.9,
          x: -0.5,
          y: 1.95,
        }),
        strikes: upperStrikes,
        /** Which way the clash knocks it. */
        side: -1,
        iron: iron(["#ff2a18", "#ff4a34", "#ff7a60", "#ffb0a0", "#ffffff"]),
        steel: steel(red, darkRed),
        gilded: gilded(red, darkRed),
        halo: "#ff3018",
        lightning: [1, 0.35, 0.25] as Vec3,
      },
      {
        line: stage.line("DRIVE", {
          width: 14.2,
          largest: 4.9,
          x: 0.5,
          y: -2,
        }),
        strikes: lowerStrikes,
        side: 1,
        iron: iron(["#1a6aff", "#3a90ff", "#6ab4ff", "#b0dcff", "#ffffff"]),
        steel: steel(blue, darkBlue),
        gilded: gilded(blue, darkBlue),
        halo: "#1a78ff",
        lightning: [0.35, 0.65, 1] as Vec3,
      },
    ];

    /** Everything flies out past the glass together. */
    const parting = (t: number) => ({
      group: place({
        scale:
          1 +
          0.1 * strike(t, exit, 6) +
          2.6 * easeIn(span(t, exit, seconds - 0.04)),
      }),
      alpha: 1 - span(t, exit + 0.3, seconds - 0.06),
    });

    function letters(t: number) {
      const out = parting(t);
      const force = surge(t);
      const formed = span(t, clash, forged);
      const tremble = (seed: number, i: number) =>
        (scatter(seed, Math.floor(t * 40), i) - 0.5) * 0.09;
      for (const word of words) {
        const { line, strikes, side } = word;
        const motion: Motion = (_, i) => {
          if (t < strikes[i]) return undefined;
          const pose: Pose =
            t < clash
              ? { x: tremble(6, i), y: tremble(7, i) }
              : {
                  x: side * 0.35 * strike(t, clash, 7),
                  y: 0.05 * Math.sin(t * 4 + i),
                };
          return {
            ...pose,
            alpha: span(t, strikes[i], strikes[i] + 0.02),
            scale: blows.reduce(
              (sum, b) => sum + b.swell * strike(t, b.at, 6.5),
              1,
            ),
            white: blows.reduce(
              (sum, b) => sum + b.white * strike(t, b.at, 9.5),
              0,
            ),
          };
        };
        /** The same letters, each as far as it has turned into a metal. */
        const share =
          (of: (x: number) => number): Motion =>
          (letter, i) => {
            const alpha = of(letter.x);
            return alpha ? together(motion(letter, i), { alpha }) : undefined;
          };
        // The gold spreads from the middle of the words to their ends.
        const gilt = (x: number) => {
          const at = awakening + 0.012 * Math.abs(x);
          return span(t, at, at + 0.09);
        };
        const gilding = share(gilt);

        if (formed < 1) {
          stage.halo(line, {
            ...out,
            motion,
            color: word.halo,
            spread: [0.06, 0.1],
            alpha: 0.75 * (1 - formed),
          });
          stage.letters(line, word.iron, {
            ...out,
            motion: (letter, i) =>
              together(motion(letter, i), {
                white: 0.6 * strike(t, strikes[i], 14),
              }),
          });
        }
        stage.halo(line, {
          ...out,
          motion: gilding,
          color: "#ffb428",
          spread: [0.1, 0.2],
          alpha: (0.3 + 0.25 * force) * out.alpha,
        });
        const sweep = glancing(t, clash + 0.3, 0.9, {
          path: [-10, 10],
          width: 1,
          strength: 0.65,
        });
        solid(stage, line, word.steel, {
          ...out,
          motion: share(() => formed),
          sweep,
          shadow: { color: "#10060a", alpha: 0.7 },
          halo: { color: word.halo, alpha: 0.28 + 0.12 * force },
          covered: ({ x }) => gilt(x) === 1,
        });
        // Fades later than the rest, for no steel shows through it any more.
        const alpha = 1 - (1 - out.alpha) ** 1.5;
        stage.letters(line, word.gilded, {
          ...out,
          alpha,
          motion: gilding,
          sweep,
        });
      }
    }

    // A new seed thirty times a second makes the lightning flicker.
    function lightning(t: number) {
      const frame = Math.floor(t * 30);
      const flicker = 1 - ((t * 30) % 1) * 0.35;
      for (const [row, { line, strikes, lightning: color }] of words.entries())
        strikes.forEach((at, i) => {
          const since = t - at;
          if (since < 0 || since > 0.2) return;
          const { x, y } = line[i];
          const seed = i + row * 10;
          bolt(stage, [x + (scatter(8, seed, 1) - 0.5) * 4, 5.2], [x, y], {
            seed: frame * 5 + seed,
            stray: 1.4,
            steps: 18,
            width: 0.22,
            color,
            alpha: (1 - since / 0.2) * flicker,
            branches: 4,
          });
        });

      // Two bundles race towards each other and meet at the clash.
      const near = span(t, 0.72, clash) ** 2;
      if (near && t < clash)
        for (const side of [-1, 1])
          for (let i = 0; i < 4; i++)
            bolt(
              stage,
              [side * 9.5, side * (1.4 - i)],
              [side * mix(9.5, 0.2, near), 0.2 * (i - 1.5)],
              {
                seed: frame * 3 + i + (side > 0 ? 9 : 0),
                stray: 1,
                steps: 16,
                width: 0.17,
                color: sideLight(side),
                alpha: flicker,
                branches: 3,
              },
            );

      for (const { at, lasts, surge: force } of blows) {
        const since = t - at;
        if (since < 0 || since > lasts) continue;
        const great = force > 0.5;
        const count = great ? 10 : 8;
        const reach = 10 * easeOut(span(since, 0, 0.12));
        for (let i = 0; i < count; i++) {
          const angle = (i / count) * fullTurn + scatter(9, frame, i) * 0.4;
          const x = Math.cos(angle) * reach;
          bolt(stage, [0, 0], [x, Math.sin(angle) * reach * 0.7], {
            seed: frame * 7 + i,
            stray: 1.3,
            steps: 16,
            width: great ? 0.16 : 0.13,
            color: at === awakening ? goldLight : sideLight(x),
            alpha: flicker * (1 - since / lasts),
            branches: 3,
          });
        }
      }

      const fallen = span(t, awakening - 0.1, awakening);
      if (fallen && t < awakening + 0.22)
        for (const side of [-1, 0, 1])
          bolt(
            stage,
            [side * 1.6, 5.4],
            [side * 1.6 * (1 - fallen), 5.4 * (1 - fallen)],
            {
              seed: frame * 11 + side,
              stray: 0.9,
              steps: 18,
              width: side ? 0.16 : 0.32,
              color: goldLight,
              alpha:
                (1 - span(t, awakening + 0.03, awakening + 0.22)) * flicker,
              branches: 4,
            },
          );

      if (t < clash + 0.3 || t > exit) return;
      const turn = Math.floor(frame / 2);
      for (let i = 0; i < 4; i++) {
        const chance = (k: number) => scatter(10, turn, i + k * 4);
        if (chance(0) > 0.5) continue;
        const side = i % 2 ? 1 : -1;
        const x = side * (1 + 6.5 * chance(1));
        bolt(
          stage,
          [x, side * -0.2],
          [x + 3 * (chance(2) - 0.5), side * -3.8],
          {
            seed: frame * 3 + i,
            stray: 0.7,
            steps: 12,
            width: 0.08,
            color: t > awakening ? goldLight : sideLight(side),
            alpha: flicker * 0.9,
            branches: 2,
          },
        );
      }
    }

    // Sparks stream out of the middle towards the glass.
    function stream(
      t: number,
      from: number,
      { seed, pace, color }: { seed: number; pace: number; color?: Vec3 },
    ) {
      if (t < from) return;
      const strength = 0.75 * Math.min(1, (t - from) * 4) * parting(t).alpha;
      for (let i = 0; i < 90; i++) {
        const rounds =
          ((t - from) * pace) / (0.7 + 0.8 * scatter(seed, i, 1)) +
          scatter(seed, i, 2);
        const age = rounds % 1;
        const angle = scatter(seed, i + Math.floor(rounds) * 17, 3) * fullTurn;
        const radius = 0.8 + 11 * age ** 2.2;
        for (let tail = 0; tail < 3; tail++) {
          const r = radius * (1 - tail * 0.05 * (0.4 + age));
          stage.sprite({
            kind: "dot",
            x: Math.cos(angle) * r,
            y: Math.sin(angle) * r * 0.72,
            z: -0.9,
            size: (0.06 + 0.26 * age * age) * (1 - tail * 0.22),
            color: color ?? sideLight(Math.cos(angle)),
            alpha: Math.min(1, age * 5) * (1 - tail * 0.3) * strength,
          });
        }
      }
    }
    function goldDust(t: number, alpha: number) {
      const since = t - awakening;
      if (since < 0) return;
      for (let i = 0; i < 90; i++) {
        const chance = (k: number) => scatter(71, i, k);
        const fallen = (since / (1.6 + 1.6 * chance(1)) + chance(2)) % 1;
        const shine = Math.sin(t * (6 + 6 * chance(4)) + i * 1.7);
        stage.sprite({
          kind: i % 4 ? "dot" : "star",
          x: -8.4 + 16.8 * chance(3) + 0.4 * Math.sin(t * 2 + i),
          y: 5 - 10 * fallen,
          z: 0.7,
          size: 0.1 + 0.2 * chance(5) ** 2,
          color: goldLight,
          alpha:
            0.9 *
            alpha *
            (0.35 + 0.65 * Math.max(0, shine)) *
            Math.min(1, since * 4) *
            Math.sin(Math.PI * fallen),
          roll: 0.2,
        });
      }
    }

    function background(t: number) {
      const { alpha } = parting(t);
      const force = surge(t);
      const corners = (0.15 + 0.2 * force) * alpha;
      stage.glow(-8, 0, 7.5, "#ff3018", corners);
      stage.glow(8, 0, 7.5, "#1a78ff", corners);
      stream(t, clash, { seed: 5, pace: 1.5 });
      stream(t, awakening, { seed: 6, pace: 1.8, color: goldLight });
      if (t > awakening)
        stage.glow(0, 0, 6.5, "#ffb428", (0.2 + 0.22 * force) * alpha);
      const charge = t < clash ? span(t, 0.62, clash) : 0;
      stage.glow(0, 0, 0.6 + 2.2 * charge, "#ffe8ff", 0.5 * charge ** 2);
      gather(stage, t, {
        y: 0,
        count: 130,
        from: 0.3,
        to: clash,
        radius: [6, 11],
        colors: ["#ff7a5a", "#6ab8ff", "#ffe6b0"],
      });
    }

    function shockwave(t: number, at: number, golden: boolean) {
      const since = t - at;
      if (since < 0) return;
      const left = 1 - span(since, 0, 0.5);
      stage.ring(
        { y: 0, radius: 1 + since * 30, width: 0.4 },
        golden ? "#fff0c0" : "#e8d8ff",
        0.5 * left,
      );
      stage.ring(
        { y: 0, radius: 0.5 + since * 20, width: 0.35 },
        golden ? "#ffc040" : "#ff9a90",
        0.6 * left,
      );
      stage.speedLines(
        { y: 0, radius: 4 + since * 9, seed: Math.floor(t * 30) },
        golden ? "#fff0c0" : "#f4ecff",
        0.5 * left,
      );
      stage.flash(
        golden ? "#fff2d0" : "#f4ecff",
        0.17 * (1 - span(since, 0, 0.14)),
      );
      const sparks = golden
        ? [goldSparks, ["#fff8dc", "#ffc030"]]
        : [
            ["#ff6a50", "#ffd0c0"],
            ["#4a9aff", "#d0ecff"],
          ];
      sparks.forEach((colors, i) =>
        burst(stage, t, at, {
          seed: 61 + i + (golden ? 7 : 0),
          count: 110,
          speed: [8, 30],
          life: [0.4, 1.1],
          colors,
          gravity: -4,
        }),
      );
    }

    return (t) => {
      background(t);
      letters(t);
      lightning(t);
      shockwave(t, clash, false);
      shockwave(t, awakening, true);
      goldDust(t, parting(t).alpha);
      confetti(stage, t, awakening, {
        seed: 75,
        count: 90,
        speed: [9, 24],
        fan: fullTurn,
        fall: 2.4,
        lasts: 1.7,
        size: [0.09, 0.19],
        colors: ["#ffd23a", "#fff0a8", "#ffab1a", "#ffffff"],
        depth: 2.2,
        until: seconds,
      });
      glints(stage, t, [
        [-6.2, 3.1, awakening + 0.12, 1.5],
        [6.4, -0.8, awakening + 0.26, 1.4],
        [0.2, 3.2, awakening + 0.44, 1.2],
        [-5.4, -3.2, awakening + 0.62, 1.3],
        [5.2, 2.9, awakening + 0.8, 1.4],
      ]);
      const gone = span(t, exit, seconds - 0.04);
      stage.flash(
        "#fff4e0",
        0.5 * span(gone, 0.45, 0.8) * (1 - span(gone, 0.8, 1)),
      );
    };
  },
};
