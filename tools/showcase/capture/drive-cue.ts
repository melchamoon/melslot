import assert from "node:assert/strict";
import { currentLegend } from "../../../src/engine/legend.ts";
import { driveGainCue } from "../../../src/engine/sound-cues.ts";
import type { GameState, Spin } from "../../../src/engine/types.ts";

// Keep a separate record of the actual increase. The seventh lamp shows
// the running total, and a DUAL BONUS win can also pay on the same stop.
export function driveAddition(
  active: GameState,
  settled: GameState,
  spin: Spin,
) {
  const note = driveGainCue(settled, spin);
  if (!currentLegend(active) || active.bonusNotice) {
    assert.equal(note, "");
    return undefined;
  }
  assert(active.legend && settled.legend);
  const added = settled.legend.total - active.legend.total;
  assert.equal(added, settled.legend.value);
  assert.equal(note, added >= 100 ? "hotCut" : added ? "buildUp" : "");
  return { mode: active.mode, added, total: settled.legend.total, note };
}
