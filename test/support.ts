import type { GameState, Snapshot } from "../src/engine/types.ts";

export function snapshot(s: GameState): Snapshot {
  return { s, sound: true, fast: false, levels: {}, force: "" };
}

// Encode invalid or older records without weakening the production writer.
export function malformed(data: unknown) {
  return JSON.stringify({ format: "melslot", version: 1, data });
}
