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

type Pace = {
  movie: boolean;
  result: boolean;
};

export class AutoPlay {
  running = false;
  started = 0;
  target = 0;
  nextAt = 0;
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

  bet(s: GameState, pause: DebugPreferences["autoPause"]) {
    if (!this.running) return false;
    this.nextAt = 0;
    const verdict = s.resultBet && !s.bonusResult ? s.verdict : null;
    if (verdict?.won) this.result({ ...s, lastClip: verdict.clip }, pause);
    return true;
  }

  // Only automatic play schedules a gap between actions.
  delay(s: GameState, speed: number, pace: Pace, now = Date.now()) {
    const { movie, result } = pace;
    if (!this.running || s.spin || movie) this.nextAt = 0;
    if (!this.running || movie) return undefined;
    if (s.spin) return 180 / speed;
    if (!this.nextAt) {
      const interval = result ? 1450 : 320;
      this.nextAt = now + interval / speed;
    }
    return Math.max(0, this.nextAt - now);
  }
}
