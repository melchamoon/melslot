import type { GameState, Spin } from "./types.ts";

type BeforeStop = Pick<
  GameState,
  "mode" | "bonusType" | "hits" | "czAnnounced" | "extra"
>;

// Evaluate only the edge created by the third stop. A redraw, restored save,
// or held prize is not itself an award.
export function lightsOnAward(before: BeforeStop, spin: Spin, s: GameState) {
  return s.moviesMode !== "off" && confirmed(before, spin, s);
}
export function confirmed(before: BeforeStop, spin: Spin, s: GameState) {
  if (s.spin || spin.stopped.length !== 3) return false;
  if (before.mode === "cz" || before.mode === "extra")
    return (
      !before.czAnnounced &&
      (s.mode === "bonus" ||
        s.mode === "legend" ||
        (s.mode === "rush" && s.upper))
    );
  if (s.extra > before.extra && s.upper) return true;
  const at =
    before.mode === "rush" ||
    (before.mode === "bonus" && before.bonusType === "opening");
  return at && s.hits > before.hits;
}
