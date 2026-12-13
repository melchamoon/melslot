import type { GameState, SceneHold, Spin } from "./engine/types.ts";

// Read the settled balance, never the medal payout or the unbounded roll.
// The last stop can also open a MAX gift or spend the points immediately.
export function pointGain(before: SceneHold, spin: Spin, s: GameState) {
  if (before.mode !== "bonus" || before.legend || spin.event || !before.readout)
    return 0;
  const previous = before.readout.points;
  if (!s.bonusResult || s.points > 0) return Math.max(0, s.points - previous);

  // The balance has already been consumed by the next stage or finale.
  const room = Math.max(0, 1000 - previous);
  if (
    spin.role === "middleCherry" ||
    s.boxes.some((box) => box.reward === "max")
  )
    return room;
  return Math.min(room, spin.points?.gain ?? 0);
}
