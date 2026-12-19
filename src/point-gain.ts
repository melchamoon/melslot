import { giftInterval, livePointLimit } from "./engine/live-points.ts";
import type { GameState, SceneHold, Spin } from "./engine/types.ts";

// The bonus and ST share the same progress, even after restoring a save.
export function pointMeter(points: number, opening = false) {
  const full = points >= livePointLimit;
  const value = full || opening ? giftInterval : points % giftInterval;
  return {
    value,
    full,
    label: full ? "MAX" : value + "/" + giftInterval,
    spoken: giftInterval + "ポイント中" + value + "ポイント",
  };
}

// Read the settled balance, never the medal payout or the unbounded roll.
// The last stop can also open a MAX gift or spend the points immediately.
export function pointGain(before: SceneHold, spin: Spin, s: GameState) {
  if (before.mode !== "bonus" || before.legend || spin.event || !before.readout)
    return 0;
  const previous = before.readout.points;
  if (!s.bonusResult || s.points > 0) return Math.max(0, s.points - previous);

  // The balance has already been consumed by the next stage or finale.
  const room = Math.max(0, livePointLimit - previous);
  if (
    spin.role === "middleCherry" ||
    s.boxes.some((box) => box.reward === "max")
  )
    return room;
  return Math.min(room, spin.points?.gain ?? 0);
}
