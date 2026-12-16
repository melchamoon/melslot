import { inPractice } from "./engine/practice.ts";
import type { GameState, SceneHold } from "./engine/types.ts";

// Calibrated with tools/question-rates.ts to target 75% by caption context.
const missRates = {
  drum: 0.0038,
  guitar: 0.00935,
  duo: 0.04696,
  cz: 0.0079,
  czFinal: 0.00336,
  high: 0.00788,
  highFinal: 0.0067,
  extra: 0.00795,
  extraFinal: 0.00775,
  story: 0.0155,
} as const;

export function questionKind(
  s: GameState,
  before: SceneHold,
): keyof typeof missRates | undefined {
  const verdict = s.verdict;
  if (before.mode === "cz" || before.mode === "extra") {
    if (!verdict && !s.czFreeze) return undefined;
    const final = before.left === 1;
    if (before.mode === "extra") return final ? "extraFinal" : "extra";
    if (before.readout?.high) return final ? "highFinal" : "high";
    return final ? "czFinal" : "cz";
  }
  if (!verdict) return undefined;
  if (before.cue && !inPractice(before.cue)) return before.cue.track;
  if (before.story && before.story === verdict.story && !before.guaranteed)
    return "story";
  return undefined;
}

export function questionRate(kind: keyof typeof missRates, won: boolean) {
  return won ? 0.08 : missRates[kind];
}
