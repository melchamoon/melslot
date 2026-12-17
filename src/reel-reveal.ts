import { playSample, playSevenLanding, stopSample } from "./audio.ts";
import { sevenApproach } from "./sample-bank.ts";
import { $, element } from "./dom.ts";
import {
  reverseMoves,
  sevenMoves,
  sevenClock,
  sevenLanding,
  type Reveal,
} from "./reveal-timing.ts";
import { winningRows, wrap } from "./engine/reels.ts";
import type { JudgeKind } from "./engine/types.ts";
import "./styles/judge-reels.css";
import { driveEntry } from "./drive-entry.ts";
import { makeStrip, resetReelEffects } from "./reel-view.ts";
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

type StripMove = { cells: number; frames: Keyframe[]; duration: number };
type RevealPhase =
  "align" | "session" | "release" | "freeze" | "seven" | "drive";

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
  const faceplate = element(".faceplate");
  const driveLamps = [faceplate, element(".stops"), element(".diamonds")];
  let phase: RevealPhase | undefined;
  let clock: ReturnType<typeof guideClock> | undefined;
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
  function setPhase(next?: RevealPhase) {
    phase = next;
    if (next) frame.dataset.reveal = next;
    else delete frame.dataset.reveal;
  }
  function reset() {
    clock?.cancel();
    clock = undefined;
    clearLightGuide();
    if (entry)
      for (const lamp of driveLamps) lamp.removeAttribute("data-lamp-off");
    entry?.remove();
    entry = undefined;
    darkening = false;
    clearMontage();
    clearMoves();
    setPhase();
    delete frame.dataset.glow;
    delete frame.dataset.chance;
    delete frame.dataset.jackpot;
    delete frame.dataset.revealPaused;
    delete frame.dataset.judging;
    delete frame.dataset.blueRun;
    frame.classList.remove("flash");
    wheel.removeAttribute("aria-busy");
  }
  function cancel() {
    if (!clock) return;
    stopSample("reveal");
    stopSample("freeze");
    stopSample("rise");
    stopSample("mechanism");
    stopSample("jackpotHit");
    reset();
  }
  function pause(hidden: boolean) {
    if (!clock || clock.paused === hidden) return;
    clock.pause(hidden);
    frame.toggleAttribute("data-reveal-paused", hidden);
    for (const move of moves) {
      if (hidden) move.pause();
      else {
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
    setPhase("release");
    frame.classList.remove("flash");
    for (const reel of reels) {
      reel.classList.remove("paid");
      reel.querySelector(".hit-lit")?.classList.remove("hit-lit");
    }
  }
  function lockFlowers(to: number[], cue: Reveal) {
    clearMoves();
    setPhase("session");
    frame.dataset.glow = guideTone[cue];
    frame.classList.add("flash");
    reels.forEach((reel, i) => {
      const strip = makeStrip(i, to[i], 0);
      strip.children[1].classList.add("hit-lit");
      reel.classList.add("paid");
      reel.replaceChildren(strip);
    });
    const accent = flowerAccent(cue);
    if (accent) playSample(accent);
  }
  function drive(impact: () => void) {
    darkening = !frame.closest("[data-calm]");
    entry = driveEntry();
    for (const reel of reels) resetReelEffects(reel);
    for (const lamp of driveLamps) lamp.setAttribute("data-lamp-off", "");
    wheel.setAttribute("aria-busy", "true");
    setPhase("drive");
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
          faceplate.removeAttribute("data-lamp-off");
          impact();
        },
      ],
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
    if (clock) return;
    wheel.setAttribute("aria-busy", "true");
    setPhase("align");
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
    if (clock) return;
    wheel.setAttribute("aria-busy", "true");
    setPhase("freeze");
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
    const above = { transform: "translateY(" + -100 / 3 + "%)" };
    const home = { transform: "translateY(0)" };
    // The strip starts at the upper of the two positions and slides
    // down or up by one cell.
    const upper = from.map((position, i) => (steps[i] < 0 ? to[i] : position));
    const plan = steps.map((step) => ({
      cells: 1,
      frames: step < 0 ? [above, home] : [home, above],
      duration: freezeStep,
    }));
    animateStrips(upper, plan, "freeze");
  }
  function holdFreeze(to: number[]) {
    clearMoves();
    // The ordinary spin replaces these strips when the reels are drawn again.
    reels.forEach((reel, i) => {
      const strip = makeStrip(i, to[i], 0);
      reel.replaceChildren(strip);
    });
  }
  function animateStrips(
    from: number[],
    plan: StripMove[],
    kind: "reveal" | "freeze" = "reveal",
  ) {
    const easing = kind === "freeze" ? "ease-out" : "linear";
    reels.forEach((reel, i) => {
      const { cells, frames, duration } = plan[i];
      const strip = makeStrip(i, from[i], cells);
      reel.dataset.id = kind;
      reel.classList.remove("spinning", "paid");
      reel.replaceChildren(strip);
      moves.push(strip.animate(frames, { duration, easing, fill: "both" }));
    });
    const elapsed = clock?.elapsed();
    if (elapsed) for (const move of moves) move.currentTime = elapsed;
  }
  function lockSevens(kind: JudgeKind, to: number[]) {
    clearMoves();
    clearLightGuide();
    // End the blue montage on white as the SKY BONUS screen appears.
    clearMontage();
    stopSample(sevenApproach[kind]);
    delete frame.dataset.blueRun;
    setPhase("seven");
    frame.dataset.seven = kind;
    playSevenLanding();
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
    if (clock) return;
    const onset = performance.now();
    const plan = sevenMoves(from, kind);
    wheel.setAttribute("aria-busy", "true");
    setPhase("align");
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
    if (kind === "blue") {
      const lcd = document.querySelector(".lcd");
      if (lcd) {
        montage = playMontage(lcd, sevenLanding[kind]);
        moves.push(...montage.moves);
      }
    }
    if (glow)
      playLightGuide({
        tone: glow,
        onset,
        silent: true,
        duration: sevenLanding[kind],
      });
  }
  // Only a landing or a restored result may light the static payline.
  function showSeven(kind?: JudgeKind) {
    if (kind && phase !== "align") frame.dataset.seven = kind;
    else delete frame.dataset.seven;
  }
  return {
    get darkening() {
      return darkening;
    },
    get turning() {
      return phase === "align";
    },
    get freezing() {
      return phase === "freeze";
    },
    get active() {
      return !!clock;
    },
    get enteringDrive() {
      return phase === "drive";
    },
    get sevenLanded() {
      return phase === "seven";
    },
    start,
    drive,
    freeze,
    seven,
    showSeven,
    cancel,
    pause,
  };
}
