import type { GameState } from "./types.ts";

// Opening payouts belong to AT. A concealed boost must not change the scene.
export function gameZone(s: GameState) {
  switch (s.mode) {
    case "normal":
      return s.cue || (s.boost && !s.secret) ? "chance" : "normal";
    case "extra":
    case "cz":
      return "cz";
    case "bonus":
      return s.bonusType === "opening" ? "at" : "bonus";
    case "legend":
      return "bonus";
    default:
      return "at";
  }
}
