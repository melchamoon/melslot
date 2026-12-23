// The end of a zone. The sky opens, the two of them leap and the total takes
// the middle of the glass. Nothing tells a false end from the real one until
// the next lever.
import { cloudArt, drawBackdrop, type Art } from "./art.ts";
import { calls } from "./faces.ts";
import { createFlight } from "./flight.ts";
import type { Rgb } from "./gl.ts";
import { heatColour, type Hud } from "./hud.ts";
import { backOut, mix, random, smooth, span } from "./motion.ts";
import type { World } from "./world.ts";

export const closingArt: readonly Art[] = ["sea", "five", ...cloudArt];
/** The song steps back while the total waits for the lever. */
const quiet = 0.35;
const steps = [
  { from: 0, pause: 0.42, cue: "large", tint: [1.15, 0.95, 0.6] },
  { from: 400, pause: 0.5, cue: "large", tint: [1.4, 1, 0.45] },
  { from: 450, pause: 0.7, cue: "rainbow", tint: [1.5, 0.95, 0.4] },
  { from: 500, pause: 0.95, cue: "rainbow", tint: [1.3, 1.1, 1.3] },
] as const satisfies {
  from: number;
  pause: number;
  cue: "large" | "rainbow";
  tint: Rgb;
}[];
const tierOf = (total: number) =>
  steps.reduce((tier, { from }, i) => (total >= from ? i : tier), 0);

export function createClosing(world: World, hud: Hud) {
  const { painter, shapes, art } = world;
  const flight = createFlight(24);
  let start = Infinity;
  /** The moment at which the total lands in the middle. */
  let hit = Infinity;
  /** The lever that brings the zone back. */
  let back = Infinity;
  let savedAt = -9;
  let tier = 0;

  function strike(total: number) {
    hud.add(total - hud.goal);
    world.flare([1, 0.95, 0.8], 0.36 + tier * 0.05, 0.12);
    world.shake(16 + tier * 7);
    world.wave(640, 520, 1.3 + tier * 0.4);
    world.burst(640, 520, 44 + tier * 40, { speed: 1400 });
    world.confetti(50 + tier * 60);
  }
  return {
    /** How much of the glass the card covers. */
    get share() {
      const { time } = world;
      const open = smooth(span(time, start, Math.max(0.01, hit - start)));
      return open * (1 - smooth(span(time, back, 0.36)));
    },
    get open() {
      return start < Infinity && back === Infinity;
    },
    begin(total: number) {
      tier = tierOf(total);
      const { pause, cue } = steps[tier];
      start = world.time + 0.12;
      hit = start + pause;
      back = Infinity;
      world.silence(start, hit, quiet);
      if (tier > 1) world.land(hit, "riser", undefined, { gain: 0.8 });
      world.at(hit - 0.26, () => hud.lift(1, 0.26));
      world.land(hit, "clap");
      world.land(hit, "crash");
      world.land(hit, "boom", undefined, { gain: 0.5 + tier * 0.16 });
      world.land(hit, cue, () => strike(total));
      if (tier === 3)
        for (const [i, wait] of [0.7, 1.4].entries())
          world.land(hit + wait, i ? "jackpot" : "crackle", () => {
            world.confetti(150);
            world.flare([1, 0.9, 0.7], 0.28, 0.14);
            world.wave(640, 420, 1);
          });
      world.stay(hit + [0.35, 0.5, 0.9, 1.9][tier]);
    },
    /** The card as it stands, without the way there. */
    settle(total: number) {
      tier = tierOf(total);
      start = hit = -99;
      back = Infinity;
      hud.set(total);
      hud.lift(1, 0);
      world.silence(0, 0, quiet);
    },
    /** The lever finds the zone alive. */
    revive() {
      if (back < Infinity) return;
      back = savedAt = world.time;
      hud.lift(0, 0.42);
      world.silence(0, 0);
      world.strike("jackpot");
      world.strike("crash");
      world.flare([1, 1, 1], 0.5, 0.12);
      world.shake(24);
      world.wave(640, 340, 1.8);
      world.burst(640, 330, 90, { speed: 1500 });
      world.confetti(150);
    },
    clear() {
      if (start === Infinity) return;
      start = hit = back = Infinity;
      savedAt = -9;
      hud.lift(0, 0);
      world.silence(0, 0);
    },
    step(dt: number) {
      if (this.share > 0) flight.step(dt, 0.5, 0.1, 0.12);
    },
    draw() {
      const open = this.share;
      if (!open) return;
      const { time } = world;
      const age = Math.min(30, time - hit);
      const [r, g, b] = tier === 3 ? heatColour(4, time) : steps[tier].tint;
      drawBackdrop(painter, art.get("sea"), {
        y: -14,
        scale: 1.1 + Math.max(0, age) * 0.0014,
        alpha: open,
      });
      flight.draw(painter, art.clouds(), {
        y: 250,
        near: 1.3,
        alpha: open * 0.85,
      });
      painter.draw(shapes.glow, {
        x: 640,
        y: 400,
        width: 1500,
        height: 1080,
        tint: [r, g, b],
        alpha: open * (0.5 + 0.06 * Math.sin(time * 3.4)),
        add: 1,
      });
      const five = art.get("five");
      if (five) {
        // They meet in the air at the moment the total lands.
        const leap = backOut(span(time, hit - 0.16, 0.36), 1.25);
        const height = 830;
        painter.draw(five, {
          x: 640,
          y: mix(940, 452, leap) + Math.sin(time * 2) * 5,
          width: (height * five.width) / five.height,
          height,
          alpha: open * span(time, hit - 0.16, 0.12),
        });
      }
      painter.draw(shapes.glow, {
        x: 640,
        y: 640,
        width: 1700,
        height: 470,
        tint: [0.75, 0.93, 1.1],
        alpha: open * 0.62,
      });
      if (!world.calm && time > hit && random() < 0.3 + tier * 0.16)
        world.grains.add({
          sprite: shapes.star,
          x: random(90, 1190),
          y: random(60, 660),
          life: random(0.35, 0.8),
          from: random(44, 104),
          to: 8,
          tint: [1.4 * r, 1.3 * g, 1.3 * b],
          rise: 0.3,
        });
    },
    drawCall() {
      hud.drawCall(calls.saved, savedAt, 0.85, 300, 196);
    },
  };
}
export type Closing = ReturnType<typeof createClosing>;
