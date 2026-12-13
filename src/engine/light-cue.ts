import type { GameState, Spin } from "./types.ts";

type BeforeStop = Pick<
  GameState,
  "mode" | "bonusType" | "hits" | "czAnnounced"
>;

// Evaluate only the edge created by the third stop. A redraw, restored save,
// or held prize is not itself an award.
export function lightsOnAward(before: BeforeStop, spin: Spin, s: GameState) {
  if (s.moviesMode === "off" || s.spin || spin.stopped.length !== 3)
    return false;
  if (before.mode === "cz" || before.mode === "extra") {
    if (before.czAnnounced) return false;
    // A ceiling can end a CZ early, including a spin saved before the new cues.
    if (before.mode === "cz" && s.mode === "bonus" && s.bonusType === "opening")
      return true;
    const reveal = spin.session?.reveal;
    if (reveal) return reveal === "now" || reveal === "revive";
    // A spin saved before session cuts existed can still reach a final lock.
    return spin.event === "pass" && spin.lock === 3;
  }
  const at =
    before.mode === "rush" ||
    (before.mode === "bonus" && before.bonusType === "opening");
  return at && s.hits > before.hits;
}
