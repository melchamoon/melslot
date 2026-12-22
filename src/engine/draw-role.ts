import { standardSetting } from "./settings.ts";
import type { Mode, Role, Setting } from "./types.ts";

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
export const normalBellRate = 0.061;
// One common bell per this many games, by setting. The other bells need a
// stop order. Setting 7 doubles all bells and keeps the same share.
const commonBellGames = {
  1: 95.8,
  2: 95.8,
  3: 95.8,
  4: 87.6,
  5: 83.2,
  6: 79.1,
} as const;
export function commonBellShare(setting: Setting) {
  return 1 / (commonBellGames[standardSetting(setting)] * normalBellRate);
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
export function drawRole(mode: Mode, r: number, setting: Setting = 1): Role {
  const rates = roleRates(setting);
  if ((r -= rates.middleCherry) < 0) return "middleCherry";
  if ((r -= rates.strong) < 0) return "strong";
  if ((r -= rates.cherry) < 0) return "cherry";
  if ((r -= rates.melon) < 0) return "melon";
  if ((r -= rates.chance) < 0) return "chance";
  if ((r -= rates.replay) < 0) return "replay";
  if (
    r <
    (mode === "bonus" || mode === "legend" || mode === "finale"
      ? 0.726
      : normalBellRate * (setting === 7 ? 2 : 1))
  )
    return "bell";
  return "miss";
}
