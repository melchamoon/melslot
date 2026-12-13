import { triggerRates } from "./draw-role.ts";
import type { GameState } from "./types.ts";

// Temporary skills survive a failed phrase. The instrument and the final
// section impose a floor, so resetting temporary skills never dims them.
export function level(s: GameState, i: number) {
  if (
    (i === 1 && (s.track === "drum" || s.upper)) ||
    (i === 2 && (s.track === "guitar" || s.upper))
  )
    return 2;
  return Math.max(s.skills[i], s.phase === "st" ? 1 : 0);
}

// The thresholds are cumulative against one roll. A conversion can be
// empty, but a winning roll outside HOLD always starts a conversion.
export const conversion = {
  replay: { part: 0, win: [0.1, 0.25, 1], display: 0.4 },
  cherry: { part: 1, win: [0.4, 0.5, 1], display: 1 },
  melon: { part: 2, win: [0.4, 0.5, 1], display: 1 },
  chance: { part: 3, win: [0.2, 0.3, 1], display: 0.7 },
  strong: { part: 3, win: [1, 1, 1], display: 1 },
};
type Trigger = keyof typeof conversion;
export function isTrigger(role: string): role is Trigger {
  return Object.hasOwn(conversion, role);
}
export function chances(s: GameState, role: Trigger) {
  const { part, win, display } = conversion[role];
  const lv = level(s, part);
  const chance = win[lv];
  // Only the encore has a dedicated entry rate. All three sections use
  // the same winning interval and keep their own skill floor.
  const enter =
    s.phase === "st"
      ? chance === 1
        ? 1
        : role === "replay"
          ? 0.5
          : 0.8
      : lv
        ? 1
        : display;
  return { part, chance, enter };
}

const triggers = Object.keys(conversion).filter(isTrigger);

// V entries never count as weak or intermediate colours. During a
// pending story, however, these same roles can turn a miss into a win.
export function storyRates(s: GameState) {
  let hit = 0;
  let miss = 0;
  let upgrade = triggerRates.middleCherry;
  for (const key of triggers) {
    const { chance, enter } = chances(s, key);
    const rate = triggerRates[key];
    upgrade += rate * chance;
    if (chance === 1) continue;
    hit += rate * chance;
    miss += rate * (enter - chance);
  }
  return { hit, miss, upgrade };
}
