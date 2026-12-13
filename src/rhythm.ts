import type { GameState } from "./engine/types.ts";
import { nearest } from "./timing.ts";
import { recordTiming } from "./engine/results.ts";
import { beat } from "./audio.ts";
import { inPractice } from "./engine/practice.ts";
export function instrument(s: GameState) {
  if (s.mode === "normal")
    return s.cue?.track === "guitar" ||
      (s.cue?.track === "duo" && s.cue.left === 2)
      ? "guitar"
      : "drum";
  if (s.mode === "cz") return "drum";
  if (s.mode === "extra") return "guitar";
  return s.track;
}

// Stop timing is an optional statistic. Slot play never starts a chart or
// writes timing feedback to the LCD. Auto play bypasses this path.
export function scoreTap(s: GameState, reel: number) {
  if (
    !s.rhythm ||
    !s.spin ||
    (s.mode === "normal" && (!s.cue || inPractice(s.cue)))
  )
    return;
  const { phase, ms } = beat(s);
  const key = instrument(s);
  const distance = Math.abs(nearest(key, reel, phase) * ms);
  const record = (s.records[key] ??= {
    perfect: 0,
    great: 0,
    good: 0,
    combo: 0,
    best: 0,
  });
  const grade = distance <= 50 ? "perfect" : distance <= 100 ? "great" : "good";
  record[grade]++;
  recordTiming(s, grade);
  record.combo = grade === "good" ? 0 : record.combo + 1;
  record.best = Math.max(record.best, record.combo);
}
