import {
  revealDistance,
  revealPositions,
  sevenPositions,
  stopCount,
} from "./engine/reels.ts";
import type { GameState, JudgeKind } from "./engine/types.ts";

export type Reveal = "session" | "bonus" | "chance";
export const jackpotRise = 2000;

// The first paid game, including an upper-session win, can have several
// story levers at full count. Only the initial accepted lever opens the set.
const lengths = { intro: 20, main: 50, st: 10 } as const;
export type LeverAccent = "jackpot" | "stEntry" | "rise";
export function leverAccent(s: GameState): LeverAccent | undefined {
  if (!s.spin || s.spin.stopped.length) return undefined;
  if (s.bonusNotice) return "jackpot";
  // LIVE JUDGE borrows the ST state without opening a fresh set.
  if (s.judge) return s.judge.step === "live" ? "rise" : undefined;
  if (s.mode === "rush" && !s.hold && s.phase && s.left === lengths[s.phase])
    return "stEntry";
  return undefined;
}

function shift(cells: number) {
  return "translateY(" + (-100 * cells) / 3 + "%)";
}

// Keep the audio timestamps fixed and fit extra whole turns into the
// existing time. Speeds below are in cells per animation, not cells/ms.
const reverseRate = 1.5;

// The initial pickup and final brake both integrate to half the cruise
// speed. Their duration absorbs the rounding to a whole number of laps.
function motion(
  cells: number,
  wraps: number,
  oldCruise: number,
  rebound: number,
  settle: number,
) {
  const speed = oldCruise * reverseRate;
  const travel = cells + wraps * stopCount;
  const peak = 1 - settle;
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

  // Pairs of identical windows at equal timestamps keep the blue strips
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
  return { cells, travel, frames };
}

export function reverseMoves(from: number[], cue: Reveal) {
  const rank = (from[0] + from[2]) % 2 ? [1, 2, 0] : [1, 0, 2];
  return revealPositions().map((end, i) => {
    const distance = revealDistance(from[i], end);
    if (cue === "bonus") {
      const previous = distance + stopCount;
      const cruise = (previous * (0.88 - 0.075)) / (0.81 - 0.12);
      return {
        end,
        duration: jackpotRise,
        ...motion(previous + stopCount, 0, cruise, 0, 0),
      };
    }
    // The old session curve had no straight section. Use dy/dx at t=.5
    // of cubic-bezier(.25,.07,.64,.94), before its 10% settling period.
    const cruise = ((distance + 0.048) * (1.87 / 1.39)) / 0.9;
    return {
      end,
      duration: 820 + rank[i] * 90,
      ...motion(distance + stopCount, 0, cruise, 0.048, 0.04),
    };
  });
}

export const sevenLanding = { bonus: 1300, double: 1650, blue: 3250 };
export const sevenHold = 620;
const laps = { bonus: 1, double: 2, blue: 12 };

export function sevenMoves(from: number[], kind: JudgeKind) {
  return sevenPositions(kind).map((end, i) => {
    const cells = revealDistance(from[i], end);
    const previous = cells + laps[kind] * stopCount;
    const cruise = previous + 16;
    const extra = Math.round((previous * (reverseRate - 1)) / stopCount);
    return {
      end,
      duration: sevenLanding[kind],
      ...motion(cells, laps[kind] + extra, cruise, 0.06, 0.7 / cruise),
    };
  });
}
