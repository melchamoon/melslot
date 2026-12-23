// What the SKY BONUS stage stands on: one picture, one clock, one script.
// A scene books a sound and the picture that belongs to it for one moment.
import { createGallery } from "./art.ts";
import { createFaces, type Faces, type Words } from "./faces.ts";
import { createPainter, stageWidth, type Rgb, type Shock } from "./gl.ts";
import { clamp, decay, drift, random } from "./motion.ts";
import { createNumerals, type Numerals } from "./numerals.ts";
import { createGrains, type Seed } from "./particles.ts";
import { createShapes } from "./shapes.ts";
import type { SkyCue, Tone } from "./sound.ts";

export type Ears = {
  /** The attack is heard at that moment of performance.now(). */
  playAt: (cue: SkyCue, moment: number, tone?: Tone) => void;
  /** Sounds at once. Returns the moment at which the attack is heard. */
  strike: (cue: SkyCue, tone?: Tone) => number;
  hush: (fade?: number) => void;
  /** Cuts the song between two moments, so the next strike stands alone. It
      returns at the given level. Equal moments only move the level. */
  mute: (from: number, until: number, level?: number) => void;
  /** The player still has a finger on the button. */
  held: () => boolean;
  /** Beats of the music heard so far, and the length of one in ms. */
  beat: () => { phase: number; ms: number };
};

type Wave = { x: number; y: number; at: number; power: number; speed: number };
type Entry = { at: number; run: () => void };
// Nothing full-screen may blink more than three times in one second.
const flashGap = 0.34;
/** Half a frame. A picture is as often a touch early as it is late. */
const halfFrame = 0.008;

export function createWorld(
  canvas: HTMLCanvasElement,
  ears: Ears,
  words: Words,
  clear = false,
) {
  const painter = createPainter(canvas, clear);
  if (!painter) return undefined;
  const shapes = createShapes(painter);
  const faces: Faces = {};
  const art = createGallery(painter);
  const grains = createGrains(2600);
  let numerals: Numerals | undefined;
  const ready = Promise.allSettled([
    createFaces(painter, faces, words),
    createNumerals(painter).then((sheet) => (numerals = sheet)),
  ]);

  let time = 0;
  let base = performance.now();
  let script: Entry[] = [];
  let waves: Wave[] = [];
  let quake = { at: -9, power: 0 };
  let flash: { at: number; power: number; half: number; tint: Rgb } = {
    at: -9,
    power: 0,
    half: 0.1,
    tint: [1, 1, 1],
  };
  let until = 0;
  let answer: { from: number; run: () => void } | undefined;

  const world = {
    painter,
    shapes,
    words,
    faces,
    art,
    grains,
    ready,
    /** Less movement: no shakes, flashes or streaming clouds. */
    calm: false,
    get numerals() {
      return numerals;
    },
    get time() {
      return time;
    },
    /** The picture of this frame is seen a little after it is drawn. */
    advance(next: number, moment: number) {
      const dt = clamp(next - time, 0, 0.1);
      time = next;
      base = moment - next * 1000;
      script.sort((a, b) => a.at - b.at);
      while (script.length && script[0].at <= time + halfFrame)
        script.shift()?.run();
      if (answer && time >= answer.from && !ears.held()) {
        const { run } = answer;
        answer = undefined;
        run();
      }
      grains.step(dt);
      return dt;
    },
    /** A show is still on. The next lever cuts it short. */
    get busy() {
      return !!answer || time < until;
    },
    /** Keeps the show open until a moment on the stage clock. */
    stay(end: number) {
      until = Math.max(until, end);
    },
    /** The answer to the third stop comes when the finger leaves it. */
    answer(from: number, run: () => void) {
      answer = { from, run };
    },
    /** How long the player has been holding the answer back, 0 to 1. */
    get strain() {
      return answer ? clamp((time - answer.from) / 1.6) : 0;
    },
    /** Music and picture hold their breath ahead of something big. */
    silence(from: number, end: number, level = 1) {
      ears.mute(world.momentOf(from), world.momentOf(end), level);
    },
    momentOf: (at: number) => base + at * 1000,
    timeOf: (moment: number) => (moment - base) / 1000,

    at(when: number, run: () => void) {
      script.push({ at: when, run });
    },
    /** Lets a sound and the picture that belongs to it land together. */
    land(when: number, cue: SkyCue, run?: () => void, tone?: Tone) {
      ears.playAt(cue, world.momentOf(when), tone);
      if (run) script.push({ at: when, run });
    },
    /** A strike under the finger. The answer waits until it is heard. */
    strike(cue: SkyCue, run?: () => void, tone?: Tone) {
      const heard = Math.max(time, world.timeOf(ears.strike(cue, tone)));
      if (run) script.push({ at: heard, run });
      return heard;
    },
    /** First line of the beat grid at or after a moment. */
    grid(after: number, beats: number) {
      const { phase, ms } = ears.beat();
      const step = (beats * ms) / 1000;
      const now = world.timeOf(performance.now());
      const next = Math.ceil((phase + ((after - now) * 1000) / ms) / beats);
      return { at: now + ((next * beats - phase) * ms) / 1000, step };
    },
    beat() {
      const { phase, ms } = ears.beat();
      const now = world.timeOf(performance.now());
      return phase + ((time - now) * 1000) / ms;
    },
    clear() {
      script = [];
      answer = undefined;
      until = time;
      ears.hush();
      ears.mute(0, 0);
    },
    still() {
      waves = [];
      quake.power = flash.power = 0;
      grains.clear();
    },

    shake(power: number) {
      if (world.calm) return;
      const left = quake.power * decay(time - quake.at, 0.09);
      if (power > left) quake = { at: time, power };
    },
    flare(tint: Rgb, power: number, half = 0.09) {
      if (world.calm) return;
      const soon = time - flash.at < flashGap;
      flash = { at: soon ? flash.at : time, tint, power, half };
      if (soon) flash.power = Math.min(power, 0.16);
    },
    wave(x: number, y: number, power = 1, speed = 1500) {
      if (world.calm) return;
      waves = [...waves.slice(-3), { x, y, at: time, power, speed }];
    },
    /** Sparks and glowing beads thrown out of one point. */
    burst(
      x: number,
      y: number,
      count: number,
      { speed = 900, tint = [1, 0.86, 0.4] as Rgb, size = 26, up = 0 } = {},
    ) {
      if (world.calm) return;
      for (let i = 0; i < count; i++) {
        const angle = random(0, Math.PI * 2);
        const pace = speed * random(0.25, 1);
        const spark = i % 3 > 0;
        const seed: Seed = {
          sprite: spark ? shapes.spark : shapes.core,
          x,
          y,
          vx: Math.cos(angle) * pace,
          vy: Math.sin(angle) * pace - up,
          fall: 700,
          drag: 0.86,
          life: random(0.35, 0.95),
          from: size * random(0.6, 1.3),
          to: size * 0.2,
          stretch: spark ? 3.2 : 1,
          follow: spark,
          tint: [tint[0] * 1.7, tint[1] * 1.7, tint[2] * 1.7],
        };
        grains.add(seed);
      }
    },
    /** Paper does not flutter down in space. Beads of light float there. */
    airless: false,
    /** Paper and foil raining over the whole stage. */
    confetti(count: number) {
      if (world.calm) return;
      if (world.airless) return world.rainbow(count);
      const tints: Rgb[] = [
        [1, 0.86, 0.3],
        [0.35, 0.8, 1],
        [1, 0.45, 0.6],
        [0.6, 1, 0.65],
        [1, 1, 1],
      ];
      for (let i = 0; i < count; i++)
        grains.add({
          sprite: shapes.scrap,
          x: random(-40, stageWidth + 40),
          y: random(-420, -20),
          vx: random(-60, 60),
          vy: random(160, 420),
          fall: 60,
          drag: 0.25,
          life: random(2, 3.6),
          from: random(16, 34),
          angle: random(0, 6),
          spin: random(-4, 4),
          flutter: random(6, 14),
          tint: tints[i % tints.length],
          add: 0,
          fade: 0.2,
        });
    },

    /** Beads in all colours of the rainbow that fly apart, then hang around
        the middle and twinkle. They leave the faces and the number free. */
    rainbow(count: number) {
      const middle = { x: stageWidth / 2, y: 340 };
      for (let i = 0; i < count; i++) {
        const angle = random(0, Math.PI * 2);
        // The drag stops a bead after this share of its speed.
        const pace = random(470, 780) / 0.23;
        const shine = (shift: number) =>
          0.16 + 1.7 * (0.5 + 0.5 * Math.cos(angle * 2 - shift * 2.094)) ** 1.4;
        const bead: Seed = {
          ...middle,
          sprite: shapes.core,
          vx: Math.cos(angle) * pace,
          vy: Math.sin(angle) * pace * 0.6,
          fall: random(-22, 16),
          drag: 0.93,
          life: random(1.5, 3.2),
          from: random(9, 21),
          to: 5,
          tint: [shine(0), shine(1), shine(2)],
          rise: 0.06,
          fade: 0.45,
          twinkle: random(1.2, 2.6),
          spin: random(-0.5, 0.5),
        };
        grains.add(bead);
        // A soft halo, and now and then a star.
        if (i % 2)
          grains.add({
            ...bead,
            sprite: i % 5 ? shapes.glow : shapes.star,
            from: i % 5 ? random(46, 88) : random(38, 78),
            to: 20,
            alpha: i % 5 ? 0.5 : 0.9,
          });
      }
    },

    begin() {
      const power =
        quake.power * decay(time - quake.at, 0.09) + world.strain ** 2 * 7;
      painter.camera.x = drift(time * 28, 3) * power;
      painter.camera.y = drift(time * 31, 9) * power;
      painter.begin();
    },
    end() {
      const glare = flash.power * decay(time - flash.at, flash.half);
      const [r, g, b] = flash.tint;
      const shocks: Shock[] = waves
        .map((wave) => {
          const age = time - wave.at;
          return {
            x: wave.x,
            y: wave.y,
            // It starts around its point and stays shallow. A deep wave
            // would bend the faces on its way.
            radius: 140 + age * wave.speed,
            width: 70 + age * 160,
            strength:
              Math.min(1.8, wave.power) *
              clamp(age / 0.05) *
              clamp(1 - age / 0.65) ** 2 *
              12,
          };
        })
        .filter((wave) => wave.strength > 0.1);
      painter.end({
        flash: [r * glare, g * glare, b * glare],
        shocks,
        bloom: 0.9,
      });
    },
    dispose() {
      world.clear();
      painter.dispose();
    },
  };
  return world;
}
export type World = NonNullable<ReturnType<typeof createWorld>>;
