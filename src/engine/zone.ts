import type { GameState } from "./types.ts";

// Local presets enter a zone without its entry award. Clear everything the
// previous zone may have left, so a jump looks like a fresh entry.
export function clearZone(s: GameState) {
  s.phase = s.bonusType = s.boostView = "";
  delete s.run;
  delete s.pledge;
  delete s.parody;
  delete s.boostTalk;
  delete s.boostRare;
  s.park = s.cue = s.stamps = s.legend = s.hold = s.rematch = null;
  s.boost = s.points = s.accel = s.accelLeft = 0;
  s.upper = s.high = s.upperTicket = false;
  s.boxes = [];
}

// Opening payouts belong to AT.
export function gameZone(
  s: Pick<GameState, "mode" | "cue" | "bonusType" | "pledge">,
) {
  switch (s.mode) {
    case "normal":
      return s.cue || s.pledge?.cue ? "chance" : "normal";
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
