import type { GameState } from "./types.ts";

export const wager = 3;
export const startingMedals = 500;
export const loanMedals = 500;
export const graphInterval = 10;
export const graphLimit = 201;

export function needsMedals(s: Pick<GameState, "coins" | "bet" | "replay">) {
  return !s.bet && !s.replay && s.coins < wager;
}

export function payWager(s: Pick<GameState, "coins" | "totalIn" | "skills">) {
  if (s.skills) s.skills.borrowed = Math.max(0, s.skills.borrowed - wager);
  s.coins -= wager;
  s.totalIn += wager;
}

export function medalDifference(
  s: Pick<GameState, "coins" | "loan" | "skills">,
) {
  return s.coins + (s.skills?.spent ?? 0) - startingMedals - s.loan;
}
