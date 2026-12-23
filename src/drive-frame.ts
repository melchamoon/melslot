import { currentLegend } from "./engine/legend.ts";
import type { GameState } from "./engine/types.ts";

/** What DUAL BONUS has added while it pays out. The flight that decides its
    medals has a stage of its own. */
export function driveFrame(s: GameState) {
  const { legend } = s;
  if (s.mode !== "bonus" || !legend || legend.climb || !currentLegend(s))
    return undefined;
  const { total, value, gains } = legend;
  const settled = !s.spin && !s.bonusResult && !s.resultNotice && !s.verdict;
  return { total, gain: settled && gains ? value : 0 } as const;
}
