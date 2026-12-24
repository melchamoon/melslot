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
import { winningRows } from "./engine/reels.ts";
import type { JudgeKind } from "./engine/types.ts";
import "./styles/judge-reels.css";
import { driveBlows, driveEntry } from "./drive-entry.ts";
import { makeStrip, resetReelEffects } from "./reel-view.ts";
import { clearLightGuide, playLightGuide } from "./light-guide.ts";
import { playMontage } from "./blue-montage.ts";
import {
  driveEntryDuration,
  driveStrike,
  flowerAccent,
  guideClock,
  guideTone,
  type GuideTone,
  reelClock,
} from "./guide-timing.ts";

type StripMove = { cells: number; frames: Keyframe[]; duration: number };
type RevealPhase = "align" | "session" | "release" | "seven" | "drive";

// The wager is already saved. Only the last beat unlocks the physical
// reels. A replacement save cancels the old sequence without resuming it.
export function reelReveal(
  reels: HTMLElement[],
  resume: () => void,
  light: (cue: Reveal, onset: number) => void,
  update: () => void,
  landed: () => void,
) {
  const cabinet = element("main");
  const frame = element(".frame");
  const wheel = $("reels");
  // The strike lights the cabinet again. The caps and the arrows stay dark.
  const cabinetLamps = [element(".housing"), element(".faceplate"), $("lever")];
  const driveLamps = [...cabinetLamps, element(".stops"), element(".diamonds")];
  let phase: RevealPhase | undefined;
  let clock: ReturnType<typeof guideClock> | undefined;
  let montage: ReturnType<typeof playMontage> | undefined;
  function clearMontage() {
    montage?.remove();
    montage = undefined;
  }
  let entry: ReturnType<typeof driveEntry> | undefined;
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
    entry = undefined;
    darkening = false;
    clearMontage();
    clearMoves();
    setPhase();
    delete frame.dataset.struck;
    delete frame.dataset.glow;
    delete frame.dataset.chance;
    delete frame.dataset.jackpot;
    delete cabinet.dataset.revealPaused;
    delete frame.dataset.judging;
    delete frame.dataset.blueRun;
    frame.classList.remove("flash");
    wheel.removeAttribute("aria-busy");
  }
  function cancel() {
    if (!clock) return;
    stopSample("reveal");
    stopSample("rise");
    stopSample("mechanism");
    stopSample("jackpotHit");
    entry?.remove();
    reset();
  }
  function pause(hidden: boolean) {
    if (!clock || clock.paused === hidden) return;
    clock.pause(hidden);
    cabinet.toggleAttribute("data-reveal-paused", hidden);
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
    const running = reelClock(performance.now(), [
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
          entry?.strike((now) => running.elapsed(now) - driveStrike);
          frame.dataset.struck = "";
          for (const lamp of cabinetLamps)
            lamp.removeAttribute("data-lamp-off");
          impact();
        },
      ],
      ...driveBlows.map(
        ([at, cue]) => [driveStrike + at, () => entry?.blow(cue)] as const,
      ),
      [
        driveEntryDuration,
        () => {
          entry?.leave();
          reset();
          resume();
        },
      ],
    ]);
    clock = running;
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
  function animateStrips(from: number[], plan: StripMove[]) {
    reels.forEach((reel, i) => {
      const { cells, frames, duration } = plan[i];
      const strip = makeStrip(i, from[i], cells);
      reel.dataset.id = "reveal";
      reel.classList.remove("spinning", "paid");
      reel.replaceChildren(strip);
      moves.push(
        strip.animate(frames, { duration, easing: "linear", fill: "both" }),
      );
    });
    const elapsed = clock?.elapsed() ?? 0;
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
    landed();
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
    seven,
    showSeven,
    cancel,
    pause,
  };
}
