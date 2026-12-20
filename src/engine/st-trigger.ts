import { roleRates } from "./draw-role.ts";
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
const conversion = {
  replay: { part: 0, win: [0.1, 0.25, 1], display: 0.4 },
  cherry: { part: 1, win: [0.4, 0.5, 1], display: 1 },
  melon: { part: 2, win: [0.4, 0.5, 1], display: 1 },
  chance: { part: 3, win: [0.2, 0.3, 1], display: 0.7 },
  strong: { part: 3, win: [1, 1, 1], display: 1 },
};
type Trigger = keyof typeof conversion;
const settingSixWeights = {
  normal: { main: 1.42, st: 0.92 },
  upper: { main: 1.5, st: 1.05 },
} as const;
export function isTrigger(role: string): role is Trigger {
  return Object.hasOwn(conversion, role);
}
export function chances(s: GameState, role: Trigger) {
  const { part, win, display } = conversion[role];
  const lv = level(s, part);
  // Gift lamps and the encore floor use the same threshold. A lit role
  // always starts a story, but only its winning interval grants a right.
  const enter = lv >= 1 ? 1 : display;
  const weights = settingSixWeights[s.upper ? "upper" : "normal"];
  const weight =
    s.setting >= 6 && (s.phase === "main" || s.phase === "st")
      ? weights[s.phase] * (s.setting === 7 ? 0.615 : 1)
      : s.setting === 0
        ? 0.25
        : 1;
  const chance = win[lv] === 1 ? 1 : Math.min(enter, win[lv] * weight);
  return { part, chance, enter };
}

const triggers = Object.keys(conversion).filter(isTrigger);

// V entries never count as weak or intermediate colours. During a
// pending story, however, these same roles can turn a miss into a win.
export function storyRates(s: GameState) {
  const triggerRates = roleRates(s.setting);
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
