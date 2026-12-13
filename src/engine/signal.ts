import type { GameState } from "./types.ts";
import { isBonus } from "./rules.ts";

// Read the existing lever draw. A reload can light the same lamp without
// playing the cue again or consuming the next random number.
export function signalFor(s: GameState) {
  const { spin, signal } = s;
  if (!spin || signal === "normal") return "";
  // The gold lamp belongs to the result announced on this lever. The
  // current draw may only produce a red pre-alert, never a confirmed V.
  if (signal === "win") return spin.verdict?.won ? "victory" : "";
  const { event } = spin;
  const firstPass = event === "pass" && !s.passed;
  const win =
    firstPass ||
    isBonus(event) ||
    ["cz", "high", "extra", "at", "top", "legend", "finale"].includes(event);
  const phrase = !s.cue && !!spin.cue;
  const hold = !s.hold && spin.rush?.hold?.left === 2;
  if (win || phrase || hold || event === "hold" || event === "prelude")
    return "headsUp";
  return "";
}
