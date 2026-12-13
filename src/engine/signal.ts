import type { GameState } from "./types.ts";
import { isBonus } from "./rules.ts";

// Read the existing lever draw. A reload can light the same lamp without
// playing the cue again or consuming the next random number.
export function signalFor(s: GameState) {
  const { spin, signal } = s;
  if (!spin || signal === "normal") return "";
  const { event } = spin;
  const firstPass = event === "pass" && !s.passed;
  const win =
    firstPass ||
    isBonus(event) ||
    ["cz", "high", "extra", "at", "top", "legend", "finale"].includes(event);
  if (signal === "win") return win ? "victory" : "";
  const phrase = !s.cue && spin.cue?.left === 3;
  const hold = !s.hold && spin.rush?.hold?.left === 2;
  if (win || phrase || hold || event === "hold" || event === "prelude")
    return "headsUp";
  return "";
}
