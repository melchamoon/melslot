import type { GameState, Spin } from "./types.ts";

export const stageLengths = [16, 20, 24, 28, 32];
export function boostDuration(r: number) {
  const index = r < 0.25 ? 0 : r < 0.6 ? 1 : r < 0.8 ? 2 : r < 0.92 ? 3 : 4;
  return stageLengths[index];
}

export type BoostPhase = "" | "first" | "second" | "stage" | "miss";

export function validBoostPhase(value: unknown): value is BoostPhase {
  return ["", "first", "second", "stage", "miss"].some(
    (phase) => value === phase,
  );
}

// The committed view survives the last stop, BET and reload. Rendering must
// never infer a win from the private counter during either line of dialogue.
export function boostPhase(s: GameState): BoostPhase {
  if (s.mode !== "normal" || s.cue || s.spin?.park) return "";
  if (s.spin?.boostView !== undefined) return s.spin.boostView;
  if (s.secret) return "";
  return s.boostView || (s.boost ? "stage" : "");
}

// Called once per accepted normal lever. Keep the proposed view on the draw
// so discarding an unfinished debug wager also discards its presentation.
export function nextBoostPhase(s: GameState): BoostPhase {
  if (s.cue || (s.boost && s.secret)) return "";
  if (s.boostView === "first") return "second";
  if (s.boost) return "stage";
  return s.boostView === "second" ? "miss" : "";
}

export function settleBoost(s: GameState, spin: Spin) {
  // The previous debug flag could omit both the length and the view.
  const legacy = spin.event === "boost" && spin.boostView === undefined;
  const awarded = spin.boost ?? (legacy ? 32 : 0);
  if (spin.cue) {
    s.boost = 0;
  } else if (awarded) {
    s.boost = Math.min(32, awarded);
    s.secret = !!spin.secret;
    if (spin.boostView === undefined) s.boostView = s.secret ? "" : "stage";
    if (spin.boostView === "stage") s.boost--;
  } else if (s.boost && spin.boostView !== "second") {
    s.boost--;
  }
  if (!s.boost) s.secret = false;
}

export function restoreBoost(s: GameState, old: GameState) {
  if (!validBoostPhase(s.boostView)) throw Error("invalid stage");
  // Older saves already counted down the visible stage. Do not replay two
  // fresh hints, extend a secret stage or resurrect one after practice.
  if (s.mode !== "normal" || s.cue) {
    s.boost = 0;
    s.secret = false;
  }
  if (!Object.hasOwn(old, "boostView") && s.boost && !s.secret)
    s.boostView = "stage";
}
