import type { GameState } from "../engine/types.ts";
import type { DebugPreferences } from "./preferences.ts";

export function autoPause(
  option: DebugPreferences["autoPause"],
  clip: GameState["lastClip"],
) {
  if (!clip || option === "never") return false;
  if (["premium", "countdown", "legend", "finale"].includes(clip)) return true;
  if (option === "premium") return false;
  if (["bonus", "blue", "double", "episode"].includes(clip)) return true;
  if (option === "bonus") return false;
  if (clip === "live") return true;
  return option === "cz" && clip === "session";
}

type Pace = {
  lock: boolean;
  movie: boolean;
  recap: boolean;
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

  // Only automatic play schedules a gap between actions.
  delay(s: GameState, speed: number, pace: Pace, now = Date.now()) {
    const { lock, movie, recap } = pace;
    const push = s.attack || s.amount?.kind === "double";
    if (!this.running || s.spin || push || movie) this.nextAt = 0;
    if (!this.running || movie) return undefined;
    if (s.spin) return (lock ? 395 : 180) / speed;
    if (push) return 165 / speed;
    if (!this.nextAt) {
      const interval = recap ? 1450 : 320;
      this.nextAt = now + interval / speed;
    }
    return Math.max(0, this.nextAt - now);
  }
}
