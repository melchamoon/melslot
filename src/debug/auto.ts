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
  fast: boolean;
  lock: boolean;
  reach: boolean;
  movie: boolean;
  recap: boolean;
  waiting: boolean;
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

  // Use the cabinet's single timer. The next lever interval and the
  // 4.1s wait run concurrently, with no timer left behind after a stop.
  delay(s: GameState, speed: number, pace: Pace, now = Date.now()) {
    const { fast, lock, reach, movie, recap, waiting } = pace;
    if (!this.running || s.spin || s.attack || movie) this.nextAt = 0;
    if (!this.running || movie) return undefined;
    if (s.spin) {
      if (lock) return (fast ? 395 : 840) / speed;
      if (reach) return (fast ? 560 : 1480) / speed;
      return (fast ? 180 : 420) / speed;
    }
    if (s.attack) return (fast ? 165 : 320) / speed;
    if (!this.nextAt) {
      const interval = recap ? (fast ? 1450 : 3000) : fast ? 320 : 650;
      this.nextAt = now + interval / speed;
    }
    return waiting ? undefined : Math.max(0, this.nextAt - now);
  }
}
