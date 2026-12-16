import type { GameState } from "./types.ts";

export const normalCeiling = 850;
export const ceilings = [250, 400, 600, 750, normalCeiling] as const;

export function activeCeiling(s: Pick<GameState, "ceiling" | "setting">) {
  return s.setting === 7 ? 100 : (s.ceiling ?? normalCeiling);
}
