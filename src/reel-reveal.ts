import { playSample, stopSample } from "./audio.ts";
import { $, element } from "./dom.ts";
import { reverseMoves, type Reveal } from "./reveal-timing.ts";
import { makeStrip } from "./reel-view.ts";
import { clearLightGuide } from "./light-guide.ts";
import { guideClock, guideTone } from "./guide-timing.ts";

// The wager is already saved. Only the last beat unlocks the physical
// reels. A replacement save cancels the old sequence without resuming it.
export function reelReveal(
  reels: HTMLElement[],
  resume: () => void,
  light: (cue: Reveal, onset: number) => void,
) {
  const frame = element(".frame");
  const wheel = $("reels");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let clock: ReturnType<typeof guideClock> | undefined;
  const moves: Animation[] = [];
  function clearMoves() {
    while (moves.length) moves.pop()?.cancel();
  }
  function reset() {
    clock?.cancel();
    clock = undefined;
    clearLightGuide();
    clearMoves();
    delete frame.dataset.reveal;
    delete frame.dataset.glow;
    delete frame.dataset.chance;
    delete frame.dataset.jackpot;
    delete frame.dataset.revealPaused;
    frame.classList.remove("flash");
    wheel.removeAttribute("aria-busy");
  }
  function cancel() {
    if (!clock) return;
    stopSample("reveal");
    reset();
  }
  function pause(hidden: boolean) {
    if (!clock || clock.paused === hidden) return;
    clock.pause(hidden);
    frame.toggleAttribute("data-reveal-paused", hidden);
    for (const move of moves) {
      if (hidden) move.pause();
      else if (!motion.matches) {
        // A shorter wheel may already be at rest. play() on a finished
        // animation would rewind it just before the final wheel lands.
        const duration = Number(move.effect?.getTiming().duration);
        if (clock.elapsed() >= duration) move.finish();
        else {
          move.play();
          move.currentTime = clock.elapsed();
        }
      }
    }
  }
  function release() {
    frame.dataset.reveal = "release";
    frame.classList.remove("flash");
    for (const reel of reels) {
      reel.classList.remove("paid");
      reel.querySelector(".hit-lit")?.classList.remove("hit-lit");
    }
  }
  function lockFlowers(to: number[], cue: Reveal) {
    clearMoves();
    frame.dataset.reveal = "session";
    frame.dataset.glow = guideTone[cue];
    if (!motion.matches) frame.classList.add("flash");
    reels.forEach((reel, i) => {
      const strip = makeStrip(i, to[i], 0);
      strip.children[1].classList.add("hit-lit");
      reel.classList.add("paid");
      reel.replaceChildren(strip);
    });
  }
  function start(from: number[], cue: Reveal, onset = performance.now()) {
    if (motion.matches || clock) return;
    wheel.setAttribute("aria-busy", "true");
    frame.dataset.reveal = "align";
    frame.toggleAttribute("data-chance", cue === "chance");
    frame.toggleAttribute("data-jackpot", cue === "bonus");
    if (cue !== "bonus") playSample("reveal");
    const plan = reverseMoves(from, cue);
    const landing = Math.max(...plan.map(({ duration }) => duration));
    clock = guideClock(onset, landing, {
      flowers: () =>
        lockFlowers(
          plan.map(({ end }) => end),
          cue,
        ),
      release: () => {
        if (cue === "chance") stopSample("reveal");
        release();
      },
      play: () => {
        reset();
        resume();
      },
    });
    light(cue, onset);
    reels.forEach((reel, i) => {
      const { cells, frames, duration } = plan[i];
      const strip = makeStrip(i, from[i], cells);
      reel.dataset.id = "reveal";
      reel.classList.remove("spinning", "paid");
      reel.replaceChildren(strip);
      moves.push(strip.animate(frames, { duration, fill: "both" }));
    });
    const elapsed = clock.elapsed();
    if (elapsed) for (const move of moves) move.currentTime = elapsed;
  }
  motion.addEventListener("change", () => {
    // Prefer a still frame without unlocking the reels early.
    if (motion.matches && clock) {
      for (const move of moves) move.pause();
      frame.classList.remove("flash");
      clearLightGuide();
    }
  });
  return {
    get active() {
      return !!clock;
    },
    start,
    cancel,
    pause,
  };
}
