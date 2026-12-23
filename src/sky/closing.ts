// The end of a zone. The total takes the middle of the glass. Nothing tells a
// false end from the real one until the next lever.
import type { Rgb } from "./gl.ts";
import { heatColour, type Hud } from "./hud.ts";
import { random, smooth, span } from "./motion.ts";
import type { World } from "./world.ts";

/** One size of total and the show that it gets. */
export type Step = {
  from: number;
  pause: number;
  tint: Rgb;
};
/** What a zone puts behind its total. */
export type Card = {
  /** From the smallest total to the largest, four of them. */
  steps: readonly Step[];
  /** The open card leaves nothing of the scene in sight. */
  covers: boolean;
  /** Height at which the total stands. */
  middle: number;
  step?: (dt: number) => void;
  draw: (look: { open: number; hit: number; tint: Rgb }) => void;
};
/** The song steps back while the total waits for the lever. */
const quiet = 0.35;
/** Seconds from the landing of the largest total to each new shower. */
const showers = [0.7, 1.4] as const;

export function createClosing(world: World, hud: Hud, card: Card) {
  const { shapes } = world;
  const { steps, middle } = card;
  const top = steps.length - 1;
  const tierOf = (total: number) =>
    steps.reduce((tier, { from }, i) => (total >= from ? i : tier), 0);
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
    world.wave(640, middle, 1.3 + tier * 0.4);
    world.burst(640, middle, 44 + tier * 40, { speed: 1400 });
    world.confetti(50 + tier * 60);
  }
  /** The largest total celebrates twice more. */
  function shower() {
    world.confetti(150);
    world.flare([1, 0.9, 0.7], 0.28, 0.14);
    world.wave(640, 420, 1);
  }
  /** How far the card is open. */
  function share() {
    const { time } = world;
    const open = smooth(span(time, start, Math.max(0.01, hit - start)));
    return open * (1 - smooth(span(time, back, 0.36)));
  }
  return {
    /** Nothing of the scene can be seen. */
    get covering() {
      return card.covers && share() >= 1;
    },
    get open() {
      return start < Infinity && back === Infinity;
    },
    begin(total: number) {
      tier = tierOf(total);
      start = world.time + 0.12;
      hit = start + steps[tier].pause;
      back = Infinity;
      world.silence(start, hit, quiet);
      world.at(hit - 0.26, () => hud.lift(middle, 0.26));
      // Every total has this one sound, and nothing else strikes with it.
      world.land(hit, "finale", () => strike(total));
      if (tier === top)
        for (const wait of showers) world.at(hit + wait, shower);
      world.stay(hit + [0.35, 0.5, 0.9, 1.9][tier]);
    },
    /** The card as it stands, without the way there. */
    settle(total: number) {
      tier = tierOf(total);
      start = hit = -99;
      back = Infinity;
      hud.set(total);
      hud.lift(middle, 0);
      world.silence(0, 0, quiet);
    },
    /** The lever finds the zone alive. */
    revive() {
      if (back < Infinity) return;
      back = savedAt = world.time;
      hud.lift(null, 0.42);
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
      hud.lift(null, 0);
      world.silence(0, 0);
    },
    step(dt: number) {
      if (share() > 0) card.step?.(dt);
    },
    draw() {
      const open = share();
      if (!open) return;
      const { time } = world;
      const tint = tier === top ? heatColour(4, time) : steps[tier].tint;
      card.draw({ open, hit, tint });
      if (!world.calm && time > hit && random() < 0.3 + tier * 0.16)
        world.grains.add({
          sprite: shapes.star,
          x: random(90, 1190),
          y: random(60, 660),
          life: random(0.35, 0.8),
          from: random(44, 104),
          to: 8,
          tint: [1.4 * tint[0], 1.3 * tint[1], 1.3 * tint[2]],
          rise: 0.3,
        });
    },
    drawCall() {
      hud.drawCall(world.words.calls.saved, savedAt, 0.85, 300, 196);
    },
  };
}
export type Closing = ReturnType<typeof createClosing>;
