import { initial } from "../src/engine/game.ts";
import { openJudge } from "../src/engine/live-judge.ts";
import type { Setting } from "../src/engine/types.ts";
import { productionSetting } from "../src/engine/rules.ts";
import { playGame } from "../test/support.ts";

// Run the trigger and confirmation games so the saved notice follows the
// same path as in the cabinet.
export function driveAward(confirmation: "miss" | "strong", roll: number) {
  const s = initial();
  playGame(s, "legend", roll);
  playGame(s, confirmation, roll);
  return s;
}

export function liveJudgeAward(roll: number, setting?: Setting) {
  const s = initial();
  if (setting !== undefined) s.setting = setting;
  playGame(s, "judge", roll);
  playGame(s, "miss", roll);
  return s;
}

export function liveJudgeReady(roll: number, production = false) {
  const s = liveJudgeAward(roll, production ? productionSetting : undefined);
  if (!openJudge(s)) throw Error("LIVE JUDGE did not open");
  // Set up a settled checkpoint with the same fields as the target build.
  if (production) s.forced = 0;
  return s;
}
