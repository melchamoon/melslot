import assert from "node:assert/strict";
import { blueGainCue, blueTotal } from "../../../src/engine/sound-cues.ts";
import type { GameState } from "../../../src/engine/types.ts";
import type { Controls, Evidence } from "./plan.ts";

// Advance from saved totals only after a real lever or stop. The final
// increment moves to amountResult and the next lever clears it silently.
export function blueGains(
  start: GameState,
  effects: Controls["effects"],
  evidence: Evidence[],
) {
  let previous = blueTotal(start);
  return (s: GameState, step: number, time: number) => {
    const key = blueGainCue(s, previous);
    const value = blueTotal(s);
    const added = value - previous;
    previous = value;
    if (step === 4 && s.amountResult?.last === 0) {
      evidence.push({ kind: "blue-total", time, value });
    }
    if (!key) return;
    assert.equal(step, 4);
    assert(s.amount && "games" in s.amount);
    assert.equal(s.amount.gain, added);
    effects.push({ key, time, trigger: "blue-add" });
    evidence.push({ kind: "blue-add", time, step, added, value });
  };
}
