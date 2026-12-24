import { puff, solid } from "../effects.ts";
import {
  fullTurn,
  mix,
  scatter,
  smooth,
  span,
  strike,
  type Vec3,
} from "../math.ts";
import { face, gold, plate, rim, type Colors } from "../metal.ts";
import { glancing, land, together } from "../motion.ts";
import type { Metal, Motion, Scene } from "../stage.ts";

// Two strokes of the drum: the letters land, and the finished gold shines.
const beat = 0.387;
const finished = 0.97;

const lacquer: Colors = ["#020203", "#0a0608", "#1c1014", "#6a4a50", "#ffe8e0"];
const leaf: Colors = ["#6a3a04", "#d08a14", "#ffd040", "#fff0a0", "#fffdf0"];
const vermilion: Colors = [
  "#3a0204",
  "#8a0c0c",
  "#d42a18",
  "#ff8a5a",
  "#ffe0c8",
];
const back: Metal = [
  plate(vermilion, { bevel: 0.014, reflection: 0.8, highlight: 0.9 }),
  rim(gold, { growth: 0.078 }),
];
const lacquered: Metal = [
  face(lacquer, { chamfer: 0.5, gradient: 0.3, highlight: 1.8, edge: 0.3 }),
  ...back,
];
const gilded: Metal = [
  face(leaf, { chamfer: 0.5, highlight: 1.3, edge: 0.2 }),
  ...back,
];
const leafColor: Vec3 = [1, 0.82, 0.38];

/**
 * 和楽器セッション. Black lacquer lands with the drum, gold leaf flies on to it
 * letter by letter, and the second stroke makes the gold shine.
 */
export const wagakki: Scene = {
  letters: { serif: "和楽器", sans: "セッション" },
  seconds: Infinity,
  pose: 3,
  shakes: [
    [beat, 0.16, 10],
    [finished, 0.09, 13],
  ],
  compose(stage) {
    const words = [
      stage.line("和楽器", {
        face: "serif",
        width: 7,
        largest: 2.75,
        x: -4.25,
        y: -2.05,
        gap: 0,
      }),
      stage.line("セッション", {
        face: "sans",
        width: 7.6,
        largest: 1.85,
        x: 3.75,
        y: -2.35,
        gap: 0,
      }),
    ];
    const all = words.flat();
    // The leaf covers the letters from the left.
    const covered = (i: number) => 0.46 + i * 0.055;
    const covering = (t: number, i: number) =>
      smooth(span(t, covered(i), covered(i) + 0.2));

    const settling =
      (t: number, first: number): Motion =>
      (_, i) => {
        const index = first + i;
        const late = first ? 0.03 + i * 0.02 : i * 0.01;
        return together(
          land(t, beat - 0.02 + late, {
            from: "front",
            distance: 11,
            lasts: 0.17,
            shock: 0.5,
          }),
          {
            y: 0.04 * Math.sin(t * 2.2 + index * 0.5) * span(t, 1.4, 1.8),
            scale: 1 + 0.07 * strike(t, finished, 9),
          },
        );
      };
    function letters(t: number) {
      let first = 0;
      for (const line of words) {
        const start = first;
        first += line.length;
        const motion = settling(t, start);
        solid(stage, line, lacquered, {
          motion,
          shadow: { color: "#10060a", alpha: 0.7 },
          halo: {
            color: "#ffb040",
            alpha: 0.1 + 0.18 * span(t, finished, finished + 0.1),
          },
          covered: (_, i) => covering(t, start + i) === 1,
        });
        stage.letters(line, gilded, {
          motion(letter, i) {
            const pose = motion(letter, i);
            const share = covering(t, start + i);
            if (!pose || !share) return undefined;
            return together(
              { ...pose, cut: [0.86, -0.5, mix(-0.85, 0.85, share)] },
              { z: 0.02, white: 0.35 * strike(t, finished, 6) },
            );
          },
          sweep: glancing(t, 1.15, 1.7, {
            path: [-9, 9],
            width: 0.9,
            strength: 0.7,
          }),
        });
      }
    }

    function flyingLeaf(t: number) {
      for (let i = 0; i < 130; i++) {
        const chance = (k: number) => scatter(9, i, k);
        const index = i % all.length;
        const { x, y, em } = all[index];
        const lands = covered(index) + 0.2 * chance(1);
        const flown = span(t, lands - 0.3 - 0.15 * chance(2), lands);
        const gone = span(t, lands, lands + 0.25);
        if (!flown || gone === 1) continue;
        const near = smooth(flown);
        const toX = x + (chance(3) - 0.5) * em * 0.8;
        const toY = y + (chance(4) - 0.5) * em * 0.8;
        const wave = Math.sin(near * 7 + i) * 0.6 * (1 - near);
        stage.sprite({
          kind: "flake",
          x: mix(toX - 5 - 3 * chance(5), toX, near),
          y: mix(toY + 4 * (chance(6) - 0.2), toY, near) + wave,
          z: 0.6,
          size: 0.14 + 0.16 * chance(7),
          color: leafColor,
          alpha: flown < 1 ? Math.min(1, flown * 4) : 1 - gone,
          roll: i + t * 6,
          shade: 1 + 0.25 * Math.sin(t * 16 + i * 2),
          detail: chance(8),
        });
        if (flown > 0.9)
          stage.sprite({
            kind: "star",
            x: toX,
            y: toY,
            z: 0.62,
            size: 0.3,
            color: [1, 0.9, 0.55],
            alpha: 0.7 * (1 - gone),
          });
      }
      if (t < 1) return;
      for (let i = 0; i < 20; i++) {
        const chance = (k: number) => scatter(10, i, k);
        const fallen = ((t - 1) / (2 + 1.5 * chance(1)) + chance(2)) % 1;
        stage.sprite({
          kind: "flake",
          x: -7.6 + 15 * chance(3) + Math.sin(fallen * 6 + i) * 0.4,
          y: -0.6 - 3.8 * fallen,
          z: 0.6,
          size: 0.08 + 0.09 * chance(4),
          color: leafColor,
          alpha: Math.sin(fallen * Math.PI) * span(t, 1, 1.4),
          roll: i + t * 2,
          shade: 1 + 0.25 * Math.sin(t * 6 + i * 2),
          detail: chance(5),
        });
      }
    }

    function petals(t: number) {
      if (t < 0.6) return;
      for (let i = 0; i < 12; i++) {
        const chance = (k: number) => scatter(40, i, k);
        const fallen = ((t - 0.6) / (2.6 + 1.8 * chance(1)) + chance(2)) % 1;
        stage.sprite({
          kind: "petal",
          x:
            mix(-9.4, 9.4, (chance(3) + fallen * 0.55) % 1) +
            Math.sin(fallen * 9 + i) * 0.35,
          y: 4.9 - 9.8 * fallen,
          z: 0.8 * chance(4),
          size: 0.13 + 0.13 * chance(5),
          color: i % 3 ? [1, 0.78, 0.86] : [1, 0.92, 0.95],
          alpha: 0.9 * span(t, 0.6, 0.93),
          roll: (t * (1 + 2 * chance(6)) + i) % fullTurn,
          shade: 0.92 + 0.14 * Math.sin(t * 3 + i),
          detail: chance(7),
        });
      }
    }

    function drum(t: number) {
      for (const [at, color] of [
        [beat, "#ffcf90"],
        [finished, "#ffe9a0"],
      ] as const)
        for (const late of [0, 0.07, 0.14]) {
          const since = t - at - late;
          if (since <= 0) continue;
          stage.ring(
            { y: -2.2, radius: 2.4 + since * 19, width: 0.12 },
            color,
            0.34 * (1 - span(since, 0, 0.45)),
          );
        }
      puff(stage, t, beat, {
        seed: 21,
        count: 26,
        y: -3.7,
        width: 13,
        color: [0.95, 0.85, 0.7],
        alpha: 0.3,
        lasts: 0.6,
      });
    }

    return (t) => {
      letters(t);
      flyingLeaf(t);
      drum(t);
      petals(t);
    };
  },
};
