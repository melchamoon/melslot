import type { Mode, Role } from "./types.ts";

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

export function drawRole(mode: Mode, r: number): Role {
  if ((r -= triggerRates.middleCherry) < 0) return "middleCherry";
  if ((r -= triggerRates.strong) < 0) return "strong";
  if ((r -= triggerRates.cherry) < 0) return "cherry";
  if ((r -= triggerRates.melon) < 0) return "melon";
  if ((r -= triggerRates.chance) < 0) return "chance";
  if ((r -= triggerRates.replay) < 0) return "replay";
  if (r < (mode === "bonus" || mode === "legend" ? 0.726 : normalBellRate))
    return "bell";
  return "miss";
}
