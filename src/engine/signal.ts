import { currentLegend } from "./legend.ts";
import { enteringStory } from "./hold-story.ts";
import { inPractice } from "./practice.ts";
import type { Cue, GameState, Spin } from "./types.ts";

// Read the existing lever draw. A reload can light the same lamp without
// playing the cue again or consuming the next random number.
export function signalFor(s: GameState) {
  const { spin, signal } = s;
  if (!spin || signal === "normal") return "";
  // The gold lamp belongs to the result announced on this lever. The
  // current draw may only produce a red pre-alert, never a confirmed V.
  if (signal === "win") return spin.verdict?.won ? "victory" : "";
  const { event } = spin;
  const firstPass = event === "pass" && !s.passed;
  const win =
    firstPass ||
    ["cz", "high", "extra", "at", "top", "legend", "finale"].includes(event);
  const phrase = !s.cue && !!spin.cue;
  const hold = !s.hold && !!spin.rush?.hold;
  if (win || phrase || hold || event === "hold" || event === "prelude")
    return "headsUp";
  return "";
}

// Only a completed paying line belongs to the third stop. A pending
// verdict and the following lever's decorative alignments are independent.
export function payoutCue(s: GameState, spin: Spin) {
  const { role, stopped } = spin;
  if (s.spin || stopped.length !== 3 || role !== s.lastRole || s.bonusResult)
    return "";
  if (role === "replay") {
    // The failure card's replay sounds the same on either rematch outcome.
    const rematch = spin.rush?.final && spin.verdict?.kind === "hold";
    return s.replay && (!s.verdict || rematch) ? "replay" : "";
  }
  if (!s.pay) return "";
  if (role === "chance" || role === "strong") return "session";
  return role === "bell" || role === "cherry" || role === "melon" ? role : "";
}

// On the closing stop the amount moves to the result card. Compare
// totals only across a successful input, never while drawing that card.
export function blueTotal(s: GameState) {
  const current = s.amount ?? s.amountResult;
  return current?.kind === "blue" ? current.value : 0;
}
export function blueGainCue(s: GameState, previous: number) {
  const added = blueTotal(s) - previous;
  if (added <= 0) return "";
  if (!s.amount || !("games" in s.amount)) return "blueGain";
  if (s.spin) return "";
  if (added < 100) return "overlayResultSmallA";
  return added < 300 ? "overlayResultMediumA" : "overlayResultLargeA";
}

// Confirm the settled addition against the wager that earned it. The
// seventh lamp can already be in BONUS, with the full total on the LCD.
export function driveGainCue(s: GameState, spin: Spin) {
  const amount = spin.value;
  if (
    s.spin ||
    spin.stopped.length !== 3 ||
    !currentLegend(s) ||
    s.bonusNotice ||
    s.bonusResult ||
    s.verdict ||
    amount == null ||
    amount <= 0 ||
    s.legend?.value !== amount
  )
    return "";
  return amount >= 100 ? "hotCut" : "buildUp";
}

// The new V can be a full card or a seal on the previous loss. Neither
// depends on collecting the trigger symbol, or on the persistent skill lamp.
export function victoryCue(s: GameState, spin: Spin) {
  const prior = s.resultNotice;
  if (
    spin.stopped.length !== 3 ||
    s.bonusResult ||
    s.bonusNotice ||
    (prior && (prior.won || !prior.story)) ||
    !s.hold?.guaranteed ||
    enteringStory(s) !== "unison"
  )
    return "";
  return "rise";
}

// Sound the closing lever independently of any border upgrade. This
// predicate is evaluated on input, never in a render or resume handler.
export function finalLeverCue(s: GameState) {
  return s.mode === "rush" &&
    s.hold?.story &&
    s.hold.left === 1 &&
    s.spin?.rush?.final &&
    !s.spin.stopped.length &&
    !s.spin.verdict
    ? "buildUp"
    : "";
}

// Compare the current row before and after this stop. Restored lamps,
// a checkpoint and a previous row carried into guitar practice are silent.
const practiceSounds = ["", "skillUp", "fullCombo", "excellent"] as const;
export function practiceCue(s: GameState, before?: Cue) {
  const next = s.cue;
  if (
    s.mode !== "normal" ||
    s.spin ||
    s.scene ||
    s.resultNotice ||
    s.verdict ||
    !before?.course ||
    !next?.course ||
    !inPractice(next)
  )
    return "";
  const { marks, target } = next.course;
  return target === before.course.target &&
    marks.length === before.course.marks.length + 1
    ? practiceSounds[marks.at(-1) ?? 0]
    : "";
}
