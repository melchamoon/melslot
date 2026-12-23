import { standardSetting } from "./settings.ts";
import type { Role, Setting } from "./types.ts";

// Common to the reels, the ST conversion calculation and the simulator.
// Preserve the exact subtraction order, including at interval boundaries.
export const triggerRates = {
  middleCherry: 1 / 16384,
  strong: 1 / 728.2,
  cherry: 1 / 89.2,
  melon: 1 / 89.2,
  chance: 1 / 50.3,
  replay: 1 / 7.3,
} as const;
// Every state shares this rate. Outside a bonus the player is not told how to
// stop a bell, so most of them pay a single medal.
export const bellRate = 0.726;
// One common bell per this many games, by setting. It pays in full however the
// reels are stopped. The other bells need a stop order.
const commonBellGames = {
  1: 95.8,
  2: 95.8,
  3: 95.8,
  4: 87.6,
  5: 83.2,
  6: 79.1,
} as const;
export function commonBellShare(setting: Setting) {
  const games = commonBellGames[standardSetting(setting)];
  return (setting === 7 ? 2 : 1) / (games * bellRate);
}

const settingSevenRates = {
  middleCherry: triggerRates.middleCherry * 2,
  strong: triggerRates.strong * 2,
  cherry: triggerRates.cherry * 2,
  melon: triggerRates.melon * 2,
  chance: triggerRates.chance * 2,
  replay: triggerRates.replay * 1.25,
};
export function roleRates(setting: Setting) {
  return setting === 7 ? settingSevenRates : triggerRates;
}
export function drawRole(r: number, setting: Setting = 1): Role {
  const rates = roleRates(setting);
  if ((r -= rates.middleCherry) < 0) return "middleCherry";
  if ((r -= rates.strong) < 0) return "strong";
  if ((r -= rates.cherry) < 0) return "cherry";
  if ((r -= rates.melon) < 0) return "melon";
  if ((r -= rates.chance) < 0) return "chance";
  if ((r -= rates.replay) < 0) return "replay";
  return r < bellRate ? "bell" : "miss";
}
