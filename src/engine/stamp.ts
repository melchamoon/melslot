import { standardSetting } from "./settings.ts";
import type { Random, Role, Setting } from "./types.ts";

export const stampCapacity = 12;

export function countStamp(count: number | null, role: Role) {
  return count !== null && role === "replay" ? count + 1 : count;
}

export function drawFullStamp(setting: Setting, rng: Random) {
  return setting !== 0 && rng() < 0.14 + 0.015 * standardSetting(setting);
}
