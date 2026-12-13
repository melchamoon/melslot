import { revealDistance, revealPositions, stopCount } from "./engine/reels.ts";
import type { GameState } from "./engine/types.ts";

export type Reveal = "session" | "bonus" | "chance";
export const jackpotRise = 2000;

// The first paid game, including an upper-session win, can have several
// story levers at full count. Only the initial accepted lever opens the set.
const lengths = { intro: 20, main: 50, st: 10 } as const;
export function leverAccent(s: GameState) {
  if (!s.spin || s.spin.stopped.length) return undefined;
  if (s.bonusNotice) return "jackpot";
  if (s.mode === "rush" && !s.hold && s.phase && s.left === lengths[s.phase])
    return "stEntry";
  return undefined;
}

function shift(cells: number) {
  return "translateY(" + (-100 * cells) / 3 + "%)";
}

// Keep the bonus moving all the way to the attack. A short pickup and
// a sustained reverse spin precede the last braking tooth on all 3 reels.
function jackpotMotion(cells: number) {
  return [
    { transform: shift(0), easing: "cubic-bezier(.42,.03,.73,.51)" },
    { transform: shift(cells * 0.075), offset: 0.12 },
    {
      transform: shift(cells * 0.88),
      offset: 0.81,
      easing: "cubic-bezier(.23,.4,.54,.72)",
    },
    { transform: shift(cells - 1), offset: 0.967 },
    { transform: shift(cells) },
  ];
}

export function reverseMoves(from: number[], cue: Reveal) {
  const rank = (from[0] + from[2]) % 2 ? [1, 2, 0] : [1, 0, 2];
  return revealPositions().map((end, i) => {
    const distance = revealDistance(from[i], end);
    if (cue === "bonus") {
      // An extra lap keeps the longer rise brisk without replacing symbols.
      const cells = distance + stopCount;
      return {
        end,
        cells,
        duration: jackpotRise,
        frames: jackpotMotion(cells),
      };
    }
    // The ordinary reveal keeps its stagger and small mechanical rebound.
    const frames = [
      { transform: shift(0), easing: "cubic-bezier(.25,.07,.64,.94)" },
      { transform: shift(distance + 0.048), offset: 0.9 },
      { transform: shift(distance) },
    ];
    return { end, cells: distance, duration: 820 + rank[i] * 90, frames };
  });
}
