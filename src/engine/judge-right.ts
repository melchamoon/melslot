import type { GameState, JudgeRight, Setting } from "./types.ts";

// Keep the original cumulative settings. LIVE JUDGE assigns the old
// episode interval to W. Already-drawn saves preserve their own award.
const cutoffs = [0.593, 0.579, 0.604, 0.661, 0.717, 0.761];
export function doubleRate(setting: Setting) {
  return cutoffs[setting - 1];
}
export function blueRate(setting: Setting) {
  return 0.125 + setting * 0.008;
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
