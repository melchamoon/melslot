import { pickups, tracks, type Song as Track } from "../../tracks.ts";
import { burst, solid } from "../effects.ts";
import { clamp, smooth, span } from "../math.ts";
import {
  face,
  gold,
  ink,
  navy,
  paint,
  sticker,
  white,
  type Colors,
} from "../metal.ts";
import { hop, land, passing, pop, together } from "../motion.ts";
import type { Metal, Motion, Scene, Sprite } from "../stage.ts";

const exit = 1.62;
const seconds = 1.9;

const steel: Colors = ["#0c1222", "#34415c", "#8292ae", "#d2dcec", "#ffffff"];
const lapis: Colors = ["#030a4a", "#0c2aa0", "#2b5cf0", "#88b4ff", "#ffffff"];
const pink: Colors = ["#5a0636", "#c81d78", "#ff5fae", "#ffb7dc", "#ffffff"];
const violet: Colors = ["#0c0220", "#260a52", "#4a1a92", "#8a4ae0", "#e0c4ff"];

type Song = {
  track: Track;
  name: string;
  /** How many even strokes of the entrance lead up to the first beat. */
  strokes: number;
  /** The stroke that lands each letter. */
  notes: readonly number[];
  /** How hard it is, in stars. */
  level: number;
  metal: Metal;
  /** The plate behind the stars. */
  dark: Colors;
  light: string;
  sparks: readonly string[];
  kind?: Sprite["kind"];
  shine?: { width: number; strength: number };
};
/**
 * The letters bounce in on the strokes that lead up to the song. All of them
 * jump on its first beat, and the stars follow on the second.
 */
const song = (look: Song): Scene => ({
  letters: { rocknroll: look.name, shape: "★" },
  seconds,
  pose: 1.45,
  shakes: [],
  compose(stage) {
    const { track, name, level, metal, dark, light, sparks } = look;
    const { kind = "dot" } = look;
    const beat = pickups[track];
    const landings = look.notes.map((note) => (note / look.strokes) * beat);
    const rated = beat + 60 / tracks[track][1];
    const line = stage.line(name, {
      face: "rocknroll",
      width: 11.4,
      largest: 2.2,
      y: -0.62,
    });
    const slots = stage.line("★★★", {
      face: "shape",
      em: 0.5,
      y: -1.84,
      gap: 0.12,
    });
    const stars = slots.slice(0, level);
    const star: Metal = [
      face(gold, { bevel: 0.06, chamfer: 0.5, highlight: 1.6 }),
      paint(white, { growth: 0.06, front: -0.02, back: -0.2 }),
      paint(dark, {
        growth: 0.12,
        front: -0.08,
        back: -0.28,
        reflection: 0.8,
        highlight: 0.4,
      }),
    ];

    function words(t: number) {
      const motion: Motion = (_, i) => {
        const at = landings[i];
        const falling = Math.max(0, t - exit - 0.018 * ((i * 5) % 7));
        const sway = 0.015 * Math.sin(t * 5 + i) * span(t, beat + 0.2, exit);
        return together(
          land(t, at, {
            from: "below",
            distance: 2.2,
            lasts: 0.06,
            shock: 0.32,
          }),
          {
            y:
              hop(t, at, 0.17, 0.75) +
              hop(t, beat + i * 0.012, 0.2, 0.5) +
              5 * falling -
              110 * falling ** 2,
            roll:
              Math.sin(i * 2.3) * 0.06 + sway + 5 * falling * (i % 2 ? 1 : -1),
            alpha: 1 - span(t, 1.83, seconds),
          },
        );
      };
      stage.glow(
        0,
        -0.9,
        6.5,
        light,
        0.16 * span(t, 0, 0.3) * (1 - span(t, exit, seconds)),
      );
      solid(stage, line, metal, {
        motion,
        shadow: { color: "#0a0a20", alpha: 0.5 },
        sweep: passing(t, 0.95, 1.3, look.shine ?? { width: 0.8 }),
      });
      line.forEach(({ x, y }, i) =>
        burst(stage, t, landings[i], {
          seed: i + 1,
          count: 12,
          x,
          y: y - 0.8,
          angle: Math.PI / 2,
          fan: 2.4,
          speed: [2.5, 7],
          life: [0.2, 0.42],
          size: [0.05, 0.12],
          colors: sparks,
          kind,
        }),
      );
    }

    function rating(t: number) {
      const gone = span(t, exit, seconds);
      const alpha = (1 - gone) * (1 - smooth(gone));
      stage.shadow(slots, {
        color: "#0a1230",
        spread: [0, 0.03],
        alpha: 0.55 * alpha * span(t, rated - 0.1, rated),
        motion: () => ({ y: 0.25 * gone, scale: 0.92 }),
      });
      stage.letters(stars, star, {
        alpha,
        motion: (_, i) =>
          together(pop(t, rated + i * 0.1, 0.07), {
            y: 0.25 * gone,
            roll: 2.2 * (1 - clamp((t - rated + 0.05 - i * 0.1) * 5)),
          }),
      });
      stars.forEach(({ x, y }, i) =>
        burst(stage, t, rated + i * 0.1, {
          seed: 60 + i,
          count: 16,
          x,
          y,
          speed: [3, 8],
          life: [0.2, 0.42],
          size: [0.04, 0.09],
          colors: sparks,
          gravity: -2,
        }),
      );
    }

    return (t) => {
      words(t);
      rating(t);
    };
  },
});

export const stardust = song({
  track: "songDrum",
  name: "星屑スネア",
  strokes: 8,
  notes: [1, 3, 5, 6, 7],
  level: 1,
  metal: [
    face(steel, {
      bevel: 0.034,
      chamfer: 0.5,
      gradient: 1,
      highlight: 1.3,
      edge: 0.2,
    }),
    paint(ink, { growth: 0.035, bevel: 0.01, reflection: 0.6 }),
    paint(white, { growth: 0.075, front: -0.03, back: -0.18 }),
    paint(navy, {
      growth: 0.12,
      front: -0.08,
      back: -0.28,
      reflection: 0.8,
      highlight: 0.5,
    }),
  ],
  dark: navy,
  light: "#8fb0ff",
  sparks: ["#ffffff", "#dfe9f8", "#a9bfe4", "#c8d8ff"],
  kind: "badge",
  shine: { width: 0.7, strength: 0.38 },
});
export const ultramarine = song({
  track: "songGuitar",
  name: "群青リフレイン",
  strokes: 4,
  notes: [0.5, 1, 1.5, 2, 2.5, 3, 3.5],
  level: 2,
  metal: sticker(gold, lapis, { gradient: 0.8, highlight: 1.3 }),
  dark: ink,
  light: "#ffb02a",
  sparks: ["#fff3b0", "#ffd23a", "#ffffff", "#ffb02a"],
});
export const comet = song({
  track: "songDuo",
  name: "彗星ユニゾン",
  strokes: 6,
  notes: [0.5, 1, 2, 3, 4, 5],
  level: 3,
  metal: sticker(pink, violet),
  dark: violet,
  light: "#ff5fae",
  sparks: ["#ff8ac0", "#8affe0", "#ffffff", "#c89aff"],
});
