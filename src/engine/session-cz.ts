import { activeCeiling } from "./ceiling.ts";
import { debugBuild } from "../build.ts";
import { sessionOrigin } from "./session-origin.ts";
import { openLive } from "./results.ts";
import { clearZone } from "./zone.ts";
import type { GameState, Party, Spin } from "./types.ts";
export interface CZPreset {
  kind: Party;
  game: number;
  part?: number;
  overtime?: boolean;
  result: "auto" | "miss" | "now";
}

export const sessionGames = {
  cz: 8,
  high: 8,
  extra: 8,
} as const satisfies Record<Party, number>;

// The request is local to this game instance. Only the resolved spin is saved.
const requests = new WeakMap<GameState, CZPreset>();
export function prepareCZ(s: GameState, preset: CZPreset) {
  if (debugBuild) requests.set(s, { ...preset });
}
export function takeCZ(s: GameState) {
  const preset = requests.get(s);
  if (!preset) return undefined;
  requests.delete(s);
  const origin = sessionOrigin(s);
  const extra = preset.kind === "extra";
  const length = sessionGames[preset.kind];
  const game = Number.isInteger(preset.game) ? preset.game : 1;
  s.mode = extra ? "extra" : "cz";
  s.left = preset.overtime ? 0 : Math.max(1, length + 1 - Math.max(1, game));
  clearZone(s);
  // Detailed presets begin on the selected playable part.
  s.verdict = null;
  s.upper = false;
  s.bonusType = "";
  s.phase = "";
  s.high = !extra && preset.kind === "high";
  if (extra) {
    if (!s.live) {
      s.earned = s.chain = 0;
      openLive(s);
    }
  } else {
    s.live = null;
    const margin = preset.result === "miss" ? Math.max(2, s.left) : s.left;
    s.since = Math.min(s.since, activeCeiling(s) - margin);
  }
  return { ...preset, origin };
}

// The preset zone starts at the lever. Count the entry when the last stop commits it.
export function countPreset(s: GameState, spin: Spin) {
  const origin = spin.sessionOrigin;
  if (!origin || origin.mode === s.mode) return;
  if (s.mode === "cz") s.cz++;
  else if (s.mode === "extra") s.extra++;
}
