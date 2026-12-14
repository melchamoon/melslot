import type { GameState } from "./engine/types.ts";

export function sessionRoom(s: Pick<GameState, "mode" | "high">) {
  if (s.mode === "extra") return "paper";
  if (s.mode === "cz") return s.high ? "high" : "studio";
  return null;
}
