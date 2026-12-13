import { playSample, stopSample } from "./audio.ts";
import { $, element } from "./dom.ts";
import {
  reverseMoves,
  sevenMoves,
  sevenLanding,
  sevenHold,
  type Reveal,
} from "./reveal-timing.ts";
import { winningRows } from "./engine/reels.ts";
import type { JudgeKind } from "./engine/types.ts";
import "./styles/judge-reels.css";
import { makeStrip } from "./reel-view.ts";
import { clearLightGuide } from "./light-guide.ts";
import {
  flowerAccent,
  guideClock,
  guideTone,
  reelClock,
} from "./guide-timing.ts";

// The wager is already saved. Only the last beat unlocks the physical
// reels. A replacement save cancels the old sequence without resuming it.
export function reelReveal(
  reels: HTMLElement[],
  resume: () => void,
  light: (cue: Reveal, onset: number) => void,
  update: () => void,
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
    delete frame.dataset.judging;
    frame.classList.remove("flash");
    wheel.removeAttribute("aria-busy");
  }
  function cancel() {
    if (!clock) return;
    stopSample("reveal");
    stopSample("rise");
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
    const accent = flowerAccent(cue, motion.matches);
    if (accent) playSample(accent);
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
      glassOff: clearLightGuide,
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
    animateStrips(from, plan);
  }
  function animateStrips(
    from: number[],
    plan: ReturnType<typeof reverseMoves>,
  ) {
    reels.forEach((reel, i) => {
      const { cells, frames, duration } = plan[i];
      const strip = makeStrip(i, from[i], cells);
      reel.dataset.id = "reveal";
      reel.classList.remove("spinning", "paid");
      reel.replaceChildren(strip);
      moves.push(strip.animate(frames, { duration, fill: "both" }));
    });
    const elapsed = clock?.elapsed();
    if (elapsed) for (const move of moves) move.currentTime = elapsed;
  }
  function lockSevens(kind: JudgeKind, to: number[]) {
    clearMoves();
    stopSample("reveal");
    playSample("reelStop");
    frame.dataset.reveal = "seven";
    frame.dataset.seven = kind;
    reels.forEach((reel, i) => {
      const strip = makeStrip(i, to[i], 0);
      for (const row of winningRows(kind, false, i))
        strip.children[row + 1].classList.add("hit-lit");
      reel.dataset.id = String(to[i]);
      reel.classList.add("paid");
      reel.replaceChildren(strip);
    });
    update();
  }
  function seven(from: number[], kind: JudgeKind) {
    if (motion.matches || clock) return;
    const onset = performance.now();
    const plan = sevenMoves(from, kind);
    const landing = sevenLanding[kind];
    wheel.setAttribute("aria-busy", "true");
    frame.dataset.reveal = "align";
    frame.toggleAttribute("data-judging", true);
    playSample("reveal");
    clock = reelClock(onset, [
      [
        landing,
        () =>
          lockSevens(
            kind,
            plan.map(({ end }) => end),
          ),
      ],
      [
        landing + sevenHold,
        () => {
          reset();
          resume();
        },
      ],
    ]);
    animateStrips(from, plan);
  }
  // Only a landing or a restored result may light the static payline.
  function showSeven(kind?: JudgeKind) {
    if (kind && frame.dataset.reveal !== "align") frame.dataset.seven = kind;
    else delete frame.dataset.seven;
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
    get turning() {
      return frame.dataset.reveal === "align";
    },
    get active() {
      return !!clock;
    },
    start,
    seven,
    showSeven,
    cancel,
    pause,
  };
}
