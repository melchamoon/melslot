import { AutoPace } from "../auto-pace.ts";
import type { GameState } from "../engine/types.ts";
import type { DebugPreferences } from "./preferences.ts";

export function autoPause(
  option: DebugPreferences["autoPause"],
  clip: GameState["lastClip"],
) {
  if (!clip || option === "never") return false;
  if (["premium", "legend", "finale"].includes(clip)) return true;
  if (option === "premium") return false;
  if (["bonus", "blue", "double"].includes(clip)) return true;
  if (option === "bonus") return false;
  if (clip === "live") return true;
  return option === "cz" && clip === "session";
}

export class AutoPlay extends AutoPace {
  started = 0;
  target = 0;

  message = "停止中";

  begin(games: number, limit: number) {
    this.running = true;
    this.started = games;
    this.target = limit ? games + limit : 0;
    this.nextAt = 0;
    this.message = "運転中";
  }

  stop(reason = "停止中") {
    if (!this.running) return;
    this.running = false;
    this.nextAt = 0;
    this.message = reason;
  }

  result(s: GameState, pause: DebugPreferences["autoPause"]) {
    if (autoPause(pause, s.lastClip)) this.stop("当選で停止");
    else if (this.target && s.games >= this.target) this.stop("上限で停止");
  }
}
