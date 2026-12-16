import { livePointLimit } from "./engine/live-points.ts";
import type { GameState, SceneHold, Spin } from "./engine/types.ts";

// Use the meter's own limit, including when an older save is over it.
// Only the visual label changes at the cap. Keep a numeric spoken value.
export function pointMeter(points: number, limit: number) {
  const value = Math.min(points, limit);
  const full = value === limit;
  return {
    value,
    full,
    label: full ? "MAX" : value + "/" + limit + " pt",
    spoken: limit + "ポイント中" + value + "ポイント",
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
