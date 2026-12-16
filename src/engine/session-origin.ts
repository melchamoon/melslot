import type { GameState } from "./types.ts";

// Keep the previous zone for counting entries and settling an interrupted bonus.
export type SessionOrigin = Pick<GameState, "mode" | "bonusType">;

export function sessionOrigin(s: GameState): SessionOrigin {
  return { mode: s.mode, bonusType: s.bonusType };
}
