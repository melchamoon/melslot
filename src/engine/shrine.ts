import type { GameState } from "./types.ts";

export interface Shrine {
  step: "prayer" | "gift" | "blessed";
  // The first ordinary stop may be later than 100G. Keep the real counter.
  since: number;
  // Set only once an overtime miss would have ended the session.
  rescuing?: true;
}

// The prologue counts as an AT entry even though it does not add to hits.
const threshold = 100;
function eligible(s: GameState, lead = 0) {
  return (
    !s.at &&
    !s.hits &&
    !s.liveEnded &&
    s.games >= threshold - lead &&
    s.since >= threshold - lead
  );
}

export function approachingShrine(s: GameState) {
  return !s.shrine && eligible(s, 10);
}

// Called by the app between wagers, never while showing a challenge result.
export function offerShrine(s: GameState) {
  if (
    s.shrine ||
    !eligible(s) ||
    s.mode !== "normal" ||
    s.spin ||
    s.park ||
    s.cue ||
    s.pledge ||
    s.parody ||
    s.boost ||
    s.boostView ||
    s.verdict ||
    s.resultNotice ||
    s.scene
  )
    return false;
  s.shrine = { step: "prayer", since: s.since };
  return true;
}

export function entersShrinePark(s: GameState) {
  return s.shrine?.step === "blessed" && s.shrine.since === s.since;
}

export function visitingShrine(s: GameState) {
  return s.shrine?.step === "prayer" || s.shrine?.step === "gift";
}

export function restoreShrine(s: GameState, shrine?: Shrine) {
  if (shrine === undefined) return;
  const { step, since } = shrine;
  if (
    !eligible(s) ||
    !Number.isSafeInteger(since) ||
    since < threshold ||
    since > s.since ||
    (step === "blessed"
      ? s.mode !== "normal" && s.mode !== "cz"
      : (step !== "prayer" && step !== "gift") ||
        s.mode !== "normal" ||
        since !== s.since ||
        s.spin ||
        s.cue ||
        s.park ||
        s.verdict)
  )
    throw Error("invalid shrine");
  s.shrine = { step, since };
  if (shrine.rescuing !== undefined) {
    if (
      !Object.is(shrine.rescuing, true) ||
      step !== "blessed" ||
      s.mode !== "cz" ||
      s.left !== 0
    )
      throw Error("invalid shrine rescue");
    s.shrine.rescuing = true;
  }
}
