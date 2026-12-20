import { standardSetting } from "./settings.ts";
import type { GameState, JudgeRight, Setting } from "./types.ts";

// Cumulative boundary between W and red single when there is no W guarantee.
const cutoffs = [0.513, 0.499, 0.524, 0.581, 0.637, 0.535];
export function doubleRate(setting: Setting) {
  return setting === 0 ? 0.2 : cutoffs[standardSetting(setting) - 1];
}
export function blueRate(setting: Setting, upper: boolean) {
  if (setting === 0) return 0.02;
  if (setting === 6) return upper ? 0.061 : 0.0622;
  return (upper ? 0.05 : 0.06) + (setting >= 6 ? 0 : (setting - 1) * 0.008);
}

// Winning a story grants a floor, not a preselected colour. Further
// conversions can improve those odds without fixing the final blue seven.
export function rightFor(s: GameState, middle = false): JudgeRight {
  return middle
    ? { floor: "double", middle: true }
    : { floor: s.upper || s.doubleNext ? "double" : "bonus" };
}

export function improveRight(right: JudgeRight): JudgeRight {
  if (right.floor === "bonus") return { floor: "double" };
  if (right.boost === 2) return right;
  return { ...right, boost: right.boost ? 2 : 1 };
}

export function validRight(right: JudgeRight) {
  return (
    !!right &&
    typeof right === "object" &&
    (right.floor === "bonus" || right.floor === "double") &&
    (right.boost === undefined ||
      (right.floor === "double" && (right.boost === 1 || right.boost === 2))) &&
    (right.middle === undefined ||
      (Object.is(right.middle, true) && right.floor === "double"))
  );
}
export function validStoryRight(right: JudgeRight) {
  return (
    validRight(right) &&
    Object.keys(right).every((key) =>
      ["floor", "boost", "middle"].includes(key),
    )
  );
}
