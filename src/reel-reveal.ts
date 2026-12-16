import { playSample, playSevenLanding, stopSample } from "./audio.ts";
import { sevenApproach } from "./sample-bank.ts";
import { $, element } from "./dom.ts";
import {
  reverseMoves,
  sevenMoves,
  sevenClock,
  sevenHold,
  sevenLanding,
  type Reveal,
} from "./reveal-timing.ts";
import { winningRows, wrap } from "./engine/reels.ts";
import type { JudgeKind } from "./engine/types.ts";
import "./styles/judge-reels.css";
import { driveEntry } from "./drive-entry.ts";
import { makeStrip } from "./reel-view.ts";
import { clearLightGuide, playLightGuide } from "./light-guide.ts";
import { playMontage } from "./blue-montage.ts";
import type { FreezeColor } from "./engine/types.ts";
import {
  driveEntryDuration,
  driveStrike,
  flowerAccent,
  guideClock,
  guideTone,
  type GuideTone,
  reelClock,
  freezeDuration,
  freezeStep,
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
  let still: ReturnType<typeof reelClock> | undefined;
  let montage: ReturnType<typeof playMontage> | undefined;
  function clearMontage() {
    montage?.remove();
    montage = undefined;
  }
  let entry: HTMLElement | undefined;
  let darkening = false;
  const moves: Animation[] = [];
  function clearMoves() {
    while (moves.length) moves.pop()?.cancel();
  }
  function reset() {
    clock?.cancel();
    clock = undefined;
    clearLightGuide();
    entry?.remove();
    entry = undefined;
    darkening = false;
    clearMontage();
    clearMoves();
    delete frame.dataset.reveal;
    delete frame.dataset.glow;
    delete frame.dataset.chance;
    delete frame.dataset.jackpot;
    delete frame.dataset.revealPaused;
    delete frame.dataset.judging;
    delete frame.dataset.blueRun;
    frame.classList.remove("flash");
    wheel.removeAttribute("aria-busy");
  }
  function clearStill() {
    still?.cancel();
    still = undefined;
    delete frame.dataset.blueStill;
  }
  function cancel() {
    clearStill();
    if (!clock) return;
    stopSample("reveal");
    stopSample("freeze");
    stopSample("rise");
    stopSample("mechanism");
    stopSample("jackpotHit");
    reset();
  }
  function pause(hidden: boolean) {
    still?.pause(hidden);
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
  function drive(impact: () => void) {
    darkening = !motion.matches && !frame.closest("[data-calm]");
    entry = driveEntry();
    wheel.setAttribute("aria-busy", "true");
    frame.dataset.reveal = "drive";
    const onset = performance.now();
    clock = reelClock(onset, [
      // The screen is black from 400 ms. Allow a few frames before
      // replacing the actual notice, including its masked trim and lettering.
      [
        500,
        () => {
          if (!darkening) return;
          darkening = false;
          update();
        },
      ],
      [
        driveStrike,
        () => {
          entry?.setAttribute("data-strike", "");
          impact();
          if (!motion.matches && !frame.closest("[data-calm]"))
            playLightGuide({
              onset: performance.now(),
              duration: 1200,
              silent: true,
            });
        },
      ],
      [driveStrike + 1200, clearLightGuide],
      [
        driveEntryDuration,
        () => {
          reset();
          resume();
        },
      ],
    ]);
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
  // The lever moves the reels one cell down and holds them in the freeze
  // color. The glass stays dark. The caller decides what follows from
  // there: the reverse spin into the session line on a win, or the spin.
  function freeze(
    from: number[],
    color: FreezeColor,
    then: (to: number[]) => void,
    onset = performance.now(),
  ) {
    if (motion.matches || clock) return;
    wheel.setAttribute("aria-busy", "true");
    frame.dataset.reveal = "freeze";
    frame.dataset.glow = color;
    frame.classList.add("flash");
    // The outer reels drop one cell and the middle one rises one cell.
    const steps = [-1, 1, -1];
    const to = from.map((p, i) => wrap(p + steps[i]));
    playSample("freeze");
    clock = reelClock(onset, [
      [freezeStep, () => holdFreeze(to)],
      [
        freezeDuration,
        () => {
          reset();
          then(to);
        },
      ],
    ]);
    const above = "translateY(" + -100 / 3 + "%)";
    const home = "translateY(0)";
    reels.forEach((reel, i) => {
      // The strip starts at the upper of the two positions and slides
      // down or up by one cell.
      const down = steps[i] < 0;
      const strip = makeStrip(i, down ? to[i] : from[i], 1);
      reel.dataset.id = "freeze";
      reel.classList.remove("spinning", "paid");
      reel.replaceChildren(strip);
      const frames = [{ transform: above }, { transform: home }];
      if (!down) frames.reverse();
      moves.push(
        strip.animate(frames, {
          duration: freezeStep,
          easing: "ease-out",
          fill: "both",
        }),
      );
    });
    const elapsed = clock.elapsed();
    if (elapsed) for (const move of moves) move.currentTime = elapsed;
  }
  function holdFreeze(to: number[]) {
    clearMoves();
    // The ordinary spin replaces these strips when the reels are drawn again.
    reels.forEach((reel, i) => reel.replaceChildren(makeStrip(i, to[i], 0)));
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
    clearLightGuide();
    // The blue montage hands over through a short white fade.
    if (montage && !motion.matches) montage.fade();
    else montage?.remove();
    montage = undefined;
    stopSample(sevenApproach[kind]);
    delete frame.dataset.blueRun;
    frame.dataset.reveal = "seven";
    frame.dataset.seven = kind;
    playSevenLanding();
    // A restored card has no live clock. If motion was disabled during
    // the spin, the remaining time also stays still after re-enabling it.
    if (frame.hasAttribute("data-judging") && !motion.matches)
      frame.classList.add("flash");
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
  // The light guide hint, if any, lights the glass for the reverse spin.
  function seven(from: number[], kind: JudgeKind, glow?: GuideTone) {
    if (motion.matches || clock) return;
    const onset = performance.now();
    const plan = sevenMoves(from, kind);
    wheel.setAttribute("aria-busy", "true");
    frame.dataset.reveal = "align";
    frame.toggleAttribute("data-judging", true);
    frame.toggleAttribute("data-blue-run", kind === "blue");
    playSample(sevenApproach[kind]);
    clock = sevenClock(
      onset,
      kind,
      () =>
        lockSevens(
          kind,
          plan.map(({ end }) => end),
        ),
      () => {
        reset();
        resume();
      },
    );
    animateStrips(from, plan);
    const lcd = document.querySelector(".lcd");
    if (kind === "blue" && lcd) {
      montage = playMontage(lcd, sevenLanding[kind]);
      moves.push(...montage.moves);
    }
    if (glow)
      playLightGuide({
        tone: glow,
        onset,
        silent: true,
        duration: sevenLanding[kind],
      });
  }
  // Reduced motion skips the reverse spin. Give the live decision a quiet
  // rim for the usual time, without locking input or lighting a restored card.
  function stillSeven(kind: JudgeKind) {
    playSevenLanding();
    if (kind !== "blue" || !motion.matches) return;
    frame.toggleAttribute("data-blue-still", true);
    still = reelClock(performance.now(), [[sevenHold, clearStill]]);
  }
  // Only a landing or a restored result may light the static payline.
  function showSeven(kind?: JudgeKind) {
    if (still && kind !== "blue") clearStill();
    if (kind && frame.dataset.reveal !== "align") frame.dataset.seven = kind;
    else delete frame.dataset.seven;
  }
  motion.addEventListener("change", () => {
    // Prefer a still frame without unlocking the reels early.
    if (motion.matches && clock) {
      for (const move of moves) move.pause();
      delete frame.dataset.blueRun;
      delete frame.dataset.judging;
      frame.classList.remove("flash");
      clearLightGuide();
    }
  });
  return {
    get darkening() {
      return darkening;
    },
    get turning() {
      return frame.dataset.reveal === "align";
    },
    get freezing() {
      return frame.dataset.reveal === "freeze";
    },
    get active() {
      return !!clock;
    },
    start,
    drive,
    freeze,
    seven,
    stillSeven,
    showSeven,
    cancel,
    pause,
  };
}
