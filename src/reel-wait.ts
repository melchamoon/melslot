import { period } from "./engine/reels.ts";
import type { Spin } from "./engine/types.ts";

// The least time between two starts of the reels, as on a real machine.
export const reelWait = 4100;

// Symbols that a reverse spin has lined up would give away where each reel is
// once they all start together. As on a real machine, every reel then starts at
// a moment of its own, anywhere within one turn of the first.
export function scatterStarts(
  rolls = crypto.getRandomValues(new Uint16Array(3)),
) {
  const first = Math.min(...rolls);
  return Array.from(rolls, (roll) => ((roll - first) / 2 ** 16) * period);
}

// A lever within that time is accepted, drawn and shown at once. Only the
// reels start late, by themselves. The time runs from their actual start, so an
// entry card or a reverse spin that held them counts toward the next game.
export function waitTimer(now = () => performance.now()) {
  let turning: Spin | undefined;
  let started = -Infinity;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function cancel() {
    clearTimeout(timer);
    timer = undefined;
  }
  return {
    get holding() {
      return timer !== undefined;
    },
    /** Holds the reels of an accepted lever, then lets them go. */
    hold(length: number, release: () => void) {
      cancel();
      const rest = started + length - now();
      if (rest <= 0) return;
      timer = setTimeout(() => {
        timer = undefined;
        release();
      }, rest);
    },
    /** Every paint reports the game whose reels are free. True on their start. */
    turn(spin: Spin | null) {
      if (!spin || spin === turning) return false;
      turning = spin;
      started = now();
      return true;
    },
    cancel,
  };
}
