import {
  revealDistance,
  revealPositions,
  sevenPositions,
  stopCount,
} from "./engine/reels.ts";
import { reelClock, reelFlashDuration } from "./guide-timing.ts";
import { startsDrive } from "./engine/legend.ts";
import type { BonusNotice, GameState, JudgeKind } from "./engine/types.ts";

export type Reveal = "session" | "bonus" | "chance";
const jackpotRise = 2000;

// The first paid game, including an upper-session win, can have several
// story levers at full count. Only the initial accepted lever opens the set.
const lengths = { intro: 20, main: 50, st: 10 } as const;
export function startsSet(s: GameState) {
  return !!s.phase && s.left === lengths[s.phase];
}

export type LeverAccent = "jackpot" | "stEntry" | "rise" | "sirenHigh";
// start() consumes the result. The caller passes it only on that lever,
// so BET and restoring an already running spin cannot retrigger the sound.
export function leverAccent(
  s: GameState,
  priorBonus: GameState["bonusResult"] = null,
  notice: Pick<BonusNotice, "kind"> | null = null,
): LeverAccent | undefined {
  if (!s.spin || s.spin.stopped.length) return undefined;
  if (s.bonusNotice) return "jackpot";
  if (startsDrive(s, notice)) return "sirenHigh";
  // LIVE JUDGE borrows the ST state without opening a fresh set.
  if (s.judge) return s.judge.step === "live" ? "rise" : undefined;
  if (s.mode === "rush" && !s.hold && s.phase && (priorBonus || startsSet(s)))
    return "stEntry";
  return undefined;
}

function shift(cells: number) {
  return "translateY(" + (-100 * cells) / 3 + "%)";
}

// Each metric refers to one reel. Average speed includes acceleration
// and braking, but not the flash after landing.
const minSeconds = 1.5;
const reelGap = 90;
export const sessionLanding = minSeconds * 1000 + 2 * reelGap;
const minRps = 2.25;
const reverseRate = 1.5;
const minRunIn = 4; // cells of travel to accelerate and again to brake

function motion(
  cells: number,
  original: { duration: number; travel: number; cruise: number },
  duration: number,
  rebound: number,
  settle: number,
) {
  // Add only complete laps, preserving the symbol and at least the
  // previous average speed even when this lever has a longer run.
  const required = Math.max(
    (minRps * stopCount * duration) / 1000,
    (original.travel * duration) / original.duration,
  );
  const wraps = Math.ceil((required - cells) / stopCount);
  const travel = cells + wraps * stopCount;
  const peak = 1 - settle;

  // Speed is expressed in cells per full animation. Both quadratic
  // ramps integrate to half the cruising speed. Raise the old cruise
  // only if the extra laps would leave less than four cells per ramp.
  const speed = Math.max(
    (original.cruise * reverseRate * duration) / original.duration,
    (travel + rebound + 2 * minRunIn) / peak,
  );
  const ramp = peak - (travel + rebound) / speed;
  const runIn = (speed * ramp) / 2;
  const frames = [
    {
      transform: shift(0),
      offset: 0,
      easing: "cubic-bezier(.333333,0,.666667,.333333)",
    },
    { transform: shift(runIn), offset: ramp, easing: "linear" },
  ];

  // Pairs of identical windows at equal timestamps keep the strips
  // bounded at 39 + 4 cells even at over twenty turns per reveal.
  for (let lap = 1; lap <= wraps; lap++) {
    const offset = ramp + (lap * stopCount - runIn) / speed;
    frames.push(
      { offset, transform: shift(stopCount), easing: "linear" },
      { offset, transform: shift(0), easing: "linear" },
    );
  }
  frames.push(
    {
      offset: peak - ramp,
      transform: shift(cells + rebound - runIn),
      easing: "cubic-bezier(.333333,.666667,.666667,1)",
    },
    { offset: peak, transform: shift(cells + rebound), easing: "ease-out" },
  );
  if (settle)
    frames.push({ offset: 1, transform: shift(cells), easing: "linear" });
  // One lap at the cruising speed, for a spin that keeps the same pace.
  const lap = (stopCount * duration) / speed;
  return { cells, travel, frames, duration, lap };
}

export function reverseMoves(from: number[], cue: Reveal) {
  const rank = (from[0] + from[2]) % 2 ? [1, 2, 0] : [1, 0, 2];
  return revealPositions().map((end, i) => {
    const cells = revealDistance(from[i], end);
    if (cue === "bonus") {
      const original = {
        duration: jackpotRise,
        travel: cells + 2 * stopCount,
        cruise: ((cells + stopCount) * (0.88 - 0.075)) / (0.81 - 0.12),
      };
      return { end, ...motion(cells, original, jackpotRise, 0, 0) };
    }
    // The old session curve had no straight section. Use dy/dx at t=.5
    // of cubic-bezier(.25,.07,.64,.94), before its 10% settling period.
    const offset = rank[i] * reelGap;
    const original = {
      duration: 820 + offset,
      travel: cells + stopCount,
      cruise: ((cells + 0.048) * (1.87 / 1.39)) / 0.9,
    };
    return {
      end,
      ...motion(cells, original, minSeconds * 1000 + offset, 0.048, 0.04),
    };
  });
}

// The lever's colored reverse spin runs each reel at the cruising pace of
// the session reveal from the same symbols, so a win continues at speed.
export function reverseLaps(from: number[]) {
  return reverseMoves(from, "session").map(({ lap }) => lap);
}

export const sevenLanding = {
  bonus: minSeconds * 1000,
  double: 1650,
  blue: 3250,
};
export const sevenHold = reelFlashDuration;

// The next wager is unlocked a full 25 pulses after the actual landing.
// A late timer must not eat the last beats, even after a tab switch.
export function sevenClock(
  onset: number,
  kind: JudgeKind,
  land: () => void,
  finish: () => void,
  now = () => performance.now(),
) {
  const landing = sevenLanding[kind];
  const last: [number, () => void] = [landing + sevenHold, finish];
  const clock: ReturnType<typeof reelClock> = reelClock(
    onset,
    [
      [
        landing,
        () => {
          last[0] = clock.elapsed() + sevenHold;
          land();
        },
      ],
      last,
    ],
    now,
  );
  return clock;
}

const laps = { bonus: 1, double: 2, blue: 12 };

export function sevenMoves(from: number[], kind: JudgeKind) {
  return sevenPositions(kind).map((end, i) => {
    const cells = revealDistance(from[i], end);
    const previous = cells + laps[kind] * stopCount;
    const cruise = previous + 16;
    const extra = Math.round((previous * (reverseRate - 1)) / stopCount);
    const duration = sevenLanding[kind];
    const original = {
      duration: kind === "bonus" ? 1300 : duration,
      travel: previous + extra * stopCount,
      cruise,
    };
    return { end, ...motion(cells, original, duration, 0.06, 0.7 / cruise) };
  });
}
