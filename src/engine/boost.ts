import type { GameState, Spin } from "./types.ts";

export const maxStageGames = 32;
export const stageLengths = [16, 20, 24, 28, maxStageGames];
export const boostCheckpointRates: Readonly<
  Partial<Record<number, number | "setting">>
> = { 51: 0.5, 151: "setting", 301: 1, 501: 0.5, 701: 0.25 };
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
export function boostPhase(
  s: Pick<GameState, "mode" | "cue" | "spin" | "boostView">,
): BoostPhase {
  if (s.mode !== "normal" || s.cue) return "";
  if (s.spin?.park && !s.spin.park.hidden) return "";
  if (s.spin?.boostView !== undefined) return s.spin.boostView;
  return s.boostView;
}

// Called once per accepted normal lever. Keep the proposed view on the draw
// so discarding an unfinished debug wager also discards its presentation.
export function nextBoostPhase(s: GameState): BoostPhase {
  if (s.cue) return "";
  if (s.boostView === "first") return "second";
  if (s.boost) return "stage";
  return s.boostView === "second" ? "miss" : "";
}

export function settleBoost(s: GameState, spin: Spin) {
  const awarded = spin.boost ?? 0;
  if (spin.cue) {
    s.boost = 0;
  } else if (awarded) {
    s.boost = Math.min(maxStageGames, awarded);
    if (spin.boostView === "stage") s.boost--;
  } else if (s.boost && spin.boostView !== "second") {
    s.boost--;
  }
}

export function restoreBoost(s: GameState) {
  if (!validBoostPhase(s.boostView)) throw Error("invalid stage");
  // A stage never survives outside the normal screen or into practice.
  if (s.mode !== "normal" || s.cue) s.boost = 0;
}
