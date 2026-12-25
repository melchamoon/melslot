import type { Spin } from "./engine/types.ts";

// The least time between two starts of the reels, as on a real machine.
export const reelWait = 4100;

// A lever within that time is accepted at once, but its whole game waits: the
// draw, the sounds and the pictures begin together with the reels. The time runs
// from their actual start, so an entry card or a reverse spin that held them
// counts toward the next game.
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
    /** Keeps an accepted lever for later. False when its game can begin now. */
    hold(length: number, begin: () => void) {
      cancel();
      const rest = started + length - now();
      if (rest <= 0) return false;
      timer = setTimeout(() => {
        timer = undefined;
        begin();
      }, rest);
      return true;
    },
    /** Every paint reports the game whose reels are free to turn. */
    turn(spin: Spin | null) {
      if (!spin || spin === turning) return;
      turning = spin;
      started = now();
    },
    cancel,
  };
}
