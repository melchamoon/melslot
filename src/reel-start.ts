import { playSample, startSound, stopSample } from "./audio.ts";
import type { Spin } from "./engine/types.ts";
import { reelWait, scatterStarts, waitTimer } from "./reel-wait.ts";

// A lever draws the game and shows it at once. What belongs to the turning
// reels comes with them: their sound, the stop buttons and the next wait.
export function reelStart(redraw: () => void) {
  const wait = waitTimer();
  // The accepted lever whose reels have yet to turn. A restored spin has none,
  // so its reels start without a sound.
  let pulled: Spin | null = null;
  let lined: Spin | null = null;
  let answered = false;
  let sounding = false;
  // The reels that have yet to follow the first one.
  const late = new Map<number, ReturnType<typeof setTimeout>>();

  function scatter() {
    for (const [i, delay] of scatterStarts().entries()) {
      if (!delay) continue;
      const follow = () => {
        late.delete(i);
        redraw();
      };
      late.set(i, setTimeout(follow, delay));
    }
  }
  // Only the reels that stand still for nothing but the wait sound like it.
  function soundWait(on: boolean) {
    if (on === sounding) return;
    sounding = on;
    if (on) playSample("waitTone");
    else stopSample("waitTone");
  }

  return {
    /** The wait, or the last reel to start, still keeps the stops locked. */
    get holding() {
      return wait.holding || late.size > 0;
    },
    turning: (i: number) => !wait.holding && !late.has(i),
    /** Takes a lever. Its reels keep their distance from the last game. */
    pull(spin: Spin | null, length = reelWait) {
      pulled = spin;
      wait.hold(length, redraw);
    },
    /** A cue of this moment also stands for the reels that start with it. */
    answer: () => {
      answered = true;
    },
    /** A reverse spin has just shown its symbols in a line. */
    line(spin: Spin | null) {
      lined = spin;
    },
    /** Every paint tells whether an effect still covers the reels. */
    paint(spin: Spin | null, covered: boolean, away: boolean) {
      if (!covered && !wait.holding && wait.turn(spin)) {
        if (spin === lined) scatter();
        if (spin === pulled && !answered && !away) startSound();
        pulled = lined = null;
      }
      answered = false;
      soundWait(wait.holding && !covered && !away);
    },
    cancel() {
      wait.cancel();
      for (const timer of late.values()) clearTimeout(timer);
      late.clear();
      pulled = lined = null;
      soundWait(false);
    },
  };
}
