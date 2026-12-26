import type { GameState } from "./types.ts";

// Menus available from the start keep the stage's name a surprise.
export const driveLabel = "超上乗せステージ";
// The win is counted before the decision lever reveals its name.
export function revealedDrives(s: GameState) {
  return s.legends - Number(!!s.judge?.drive);
}
export function driveRecordLabel(count: number) {
  return count > 0 ? "DUAL DRIVE" : "？？？";
}

// Display names of the paid bonuses. Rename a bonus here only.
export const bonusNames = {
  bonus: "BIG BONUS",
  double: "W BONUS",
  blue: "SKY BONUS",
  opening: "プロローグBONUS",
  legend: "DUAL BONUS",
} as const;
