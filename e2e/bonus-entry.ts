import { start, stop } from "../src/engine/game.ts";
import type { GameState, JudgeKind } from "../src/engine/types.ts";
import { enterBonus } from "../test/support.ts";

export { enterBonus };

// Blue begins at 0 and draws its amount first. Close that round with misses
// so the state is in the paid part of the bonus, like the red sevens.
export function payingBonus(s: GameState, kind: JudgeKind) {
  enterBonus(s, kind);
  if (kind !== "blue") return s;
  while (s.amount || s.judge) {
    if (!start(s, "miss", () => 0.99)) throw Error("Blue amount stalled");
    for (const i of s.spin?.nav ?? [0, 1, 2]) if (s.spin) stop(s, i);
  }
  return s;
}
