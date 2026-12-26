import { bonusSetting } from "./settings.ts";
import { roleRates } from "./draw-role.ts";
import type { GameState } from "./types.ts";

// Temporary ST lamps survive a failed phrase. The instrument and the final
// section impose a floor, so resetting temporary ones never dims them.
export function level(s: GameState, i: number) {
  if (
    (i === 1 && (s.track === "drum" || s.upper)) ||
    (i === 2 && (s.track === "guitar" || s.upper))
  )
    return 2;
  return Math.max(s.stLamps[i], s.phase === "st" ? 1 : 0);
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
// Weights on the winning intervals of the first and the encore section.
// Settings 1 to 5 share theirs between regular and upper lives.
const sectionWeights = {
  1: { main: 1.2, st: 1 },
  2: { main: 1.2, st: 1 },
  3: { main: 1.25, st: 1 },
  4: { main: 1.35, st: 1 },
  5: { main: 1.4, st: 1 },
  6: { main: 1.413, st: 0.92 },
  7: { main: 0.8733, st: 0.5658 },
} as const;
const upperWeights = {
  6: { main: 1.493, st: 1.05 },
  7: { main: 0.9225, st: 0.64575 },
} as const;
function sectionWeight({
  setting: actual,
  phase,
  upper,
}: Pick<GameState, "setting" | "phase" | "upper">) {
  const setting = bonusSetting(actual);
  if (phase !== "main" && phase !== "st") return 1;
  const row =
    upper && (setting === 6 || setting === 7)
      ? upperWeights[setting]
      : sectionWeights[setting];
  return row[phase];
}
export function isTrigger(role: string): role is Trigger {
  return Object.hasOwn(conversion, role);
}
export function chances(s: GameState, role: Trigger) {
  const { part, win, display } = conversion[role];
  const lv = level(s, part);
  // Gift lamps and the encore floor use the same threshold. A lit role
  // always starts a story, but only its winning interval grants a right.
  const enter = lv >= 1 ? 1 : display;
  const chance =
    win[lv] === 1 ? 1 : Math.min(enter, win[lv] * sectionWeight(s));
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
