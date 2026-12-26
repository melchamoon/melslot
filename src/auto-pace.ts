import type { GameState } from "./engine/types.ts";

const leverDelay = 320;
const stopDelay = 180;
export function autoInterval(wait: number, rate: number) {
  return Math.max(rate > 1 ? 0 : wait, leverDelay + 3 * stopDelay) / rate;
}

type Pace = {
  movie: boolean;
  recap: boolean;
};

export class AutoPace {
  running = false;
  nextAt = 0;

  // Only automatic play schedules a gap between actions.
  delay(s: GameState, speed: number, pace: Pace, now = Date.now()) {
    const { movie, recap } = pace;
    if (!this.running || s.spin || movie) this.nextAt = 0;
    if (!this.running || movie) return undefined;
    if (s.spin) return stopDelay / speed;
    if (!this.nextAt) {
      const interval = recap ? 1450 : leverDelay;
      this.nextAt = now + interval / speed;
    }
    return Math.max(0, this.nextAt - now);
  }
}
