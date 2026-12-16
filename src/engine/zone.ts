import type { GameState } from "./types.ts";

// Local presets enter a zone without its entry award. Clear everything the
// previous zone may have left, so a jump looks like a fresh entry.
export function clearZone(s: GameState) {
  s.phase = s.bonusType = s.czFreeze = s.boostView = "";
  delete s.czHotQuestion;
  s.park = s.cue = s.stamps = s.legend = s.hold = s.rematch = null;
  s.boost = s.points = s.accel = s.accelLeft = 0;
  s.upper = s.high = s.passed = s.czAnnounced = s.upperTicket = false;
  s.secret = false;
  s.boxes = [];
}

// Opening payouts belong to AT. A concealed boost must not change the scene.
export function gameZone(s: GameState) {
  switch (s.mode) {
    case "normal":
      return s.cue ? "chance" : "normal";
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
