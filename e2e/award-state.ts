import { initial } from "../src/engine/game.ts";
import { playGame } from "../test/support.ts";

// Run the trigger and confirmation games so the saved notice follows the
// same path as in the cabinet.
export function driveAward(confirmation: "miss" | "strong", roll: number) {
  const s = initial();
  playGame(s, "legend", roll);
  playGame(s, confirmation, roll);
  return s;
}

export function liveJudgeAward(roll: number) {
  const s = initial();
  playGame(s, "judge", roll);
  playGame(s, "miss", roll);
  return s;
}
