import { freezePositions } from "./engine/reels.ts";
import { freezeColors as colors } from "./engine/session-cz.ts";
export { colors };
export const lead = 950;
export const motionMs = [155, 195];
const waitMs = 2500;
export const defaults = {
  blueGreen: waitMs,
  blueRed: waitMs,
  blueRainbow: waitMs,
  blue: waitMs,
  green: waitMs,
  red: waitMs,
  rainbow: waitMs,
};
export type Wait = keyof typeof defaults;
const upgrades = {
  green: "blueGreen",
  red: "blueRed",
  rainbow: "blueRainbow",
} as const;
export function route(color: (typeof colors)[number]): Wait[] {
  return color === "blue" ? [color] : [upgrades[color], color];
}
export function freezePlan(
  color: (typeof colors)[number],
  won: boolean,
  room: "studio" | "high" | "paper",
  waits = defaults,
) {
  let duration = 0;
  const locks = route(color).map((key, i) => {
    const onset = duration;
    duration += motionMs[i] + waits[key];
    return onset;
  });
  return { color, locks, duration, won: won || color === "rainbow", room };
}
export type Plan = ReturnType<typeof freezePlan>;

// Both presentations use the same one-cell strips, including at the wrap.
export function lockMove(from: number[], index: number) {
  const next = freezePositions(from);
  const above = { transform: "translateY(" + -100 / 3 + "%)" };
  const home = { transform: "translateY(0)" };
  const upper = from.map((p, i) => (i === 1 ? p : next[i]));
  const moves = from.map((_, i) => ({
    cells: 1,
    frames: i === 1 ? [home, above] : [above, home],
    duration: motionMs[index],
  }));
  return { next, upper, moves };
}
