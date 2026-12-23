import { standardSetting } from "./settings.ts";
import type { GameState, Random, Role, Setting } from "./types.ts";

export const stampCapacity = 12;

export function countStamp(count: number | null, role: Role) {
  return count !== null && role === "replay" ? count + 1 : count;
}

// True while the replay that fills the card is still on the reels.
export function fillsCard(s: GameState) {
  return (
    s.stamps === stampCapacity - 1 &&
    s.spin?.role === "replay" &&
    s.spin.stamps === null
  );
}

export function drawFullStamp(setting: Setting, rng: Random) {
  return setting !== 0 && rng() < 0.14 + 0.015 * standardSetting(setting);
}
