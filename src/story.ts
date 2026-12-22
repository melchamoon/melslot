import { parkDisplay } from "./engine/park.ts";
import { boostPhase } from "./engine/boost.ts";
import type { GameState } from "./engine/types.ts";
import { dailyLocations } from "./daily-stage.ts";

export function screenPlace(s: GameState) {
  if (parkDisplay(s)) return "night-park";
  if (boostPhase(s) === "stage") return "training-room";
  return s.daily.place;
}
export const locations = {
  ...dailyLocations,
  "night-park": "夜の公園",
  "training-room": "秘密の特訓場",
};
