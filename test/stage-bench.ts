import assert from "node:assert/strict";
import type { Words } from "../src/sky/faces.ts";
import type { SkyCue } from "../src/sky/sound.ts";
import { createWorld } from "../src/sky/world.ts";

// Stands in for the canvas and its contexts. Every call answers with the same
// blank, so a stage can run its whole show without drawing a picture.
const blank: object = new Proxy(() => {}, {
  get: (_, key) =>
    key === Symbol.toPrimitive
      ? () => 1
      : typeof key === "string" && /^[A-Z][A-Z0-9_]*$/.test(key)
        ? 1
        : blank,
  apply: () => blank,
  set: () => true,
});
Object.assign(globalThis, { document: blank, Image: blank });

const frameMs = 1000 / 60;
/** One world with its own clock. Nothing here waits for real time. */
export function openBench(words: Words) {
  let now = 1000;
  let held = false;
  let frames = 0;
  const booked: number[] = [];
  const cues: SkyCue[] = [];
  const pressed: SkyCue[] = [];
  performance.now = () => now;
  const canvas = Object.create(null);
  canvas.getContext = () => blank;
  canvas.addEventListener = () => {};
  const ears = {
    playAt: (cue: SkyCue, moment: number) => {
      booked.push(moment);
      cues.push(cue);
    },
    // The device needs a moment to sound the strike under the finger.
    strike: (cue: SkyCue) => {
      pressed.push(cue);
      return now + 60;
    },
    hush() {},
    mute() {},
    held: () => held,
    beat: () => ({ phase: now / 400, ms: 400 }),
  };
  const world = createWorld(canvas, ears, words);
  assert(world);
  // Sets the stage clock.
  world.advance(now / 1000, now);
  return {
    world,
    /** When each booked sound strikes. */
    booked,
    /** Their names, in the same order. */
    cues,
    /** What sounded at once instead, in order. */
    pressed,
    hold: (value: boolean) => (held = value),
    /** Pictures are drawn now and then, just to see that they can be. */
    frame: (step: (dt: number) => void, draw: () => void) => {
      now += frameMs;
      step(world.advance(now / 1000, now));
      if (frames++ % 12 === 0) draw();
    },
  };
}
