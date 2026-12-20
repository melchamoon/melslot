import { activeCeiling } from "./ceiling.ts";
import { debugBuild } from "../build.ts";
import { sessionOrigin } from "./session-origin.ts";
import { openLive } from "./results.ts";
import { clearZone } from "./zone.ts";
import type {
  GameState,
  Party,
  Random,
  FreezeColor,
  Role,
  Spin,
} from "./types.ts";

export interface CZPreset {
  kind: Party;
  game: number;
  result: "auto" | "miss" | "now" | "revive";
  // The color plays on the next lever.
  freeze?: "auto" | "none" | FreezeColor;
}

export const sessionGames = {
  cz: 8,
  high: 8,
  extra: 10,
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
  const revive = preset.result === "revive";
  const extra = preset.kind === "extra" || revive;
  const length = sessionGames[extra ? "extra" : preset.kind];
  const game = Number.isInteger(preset.game) ? preset.game : 1;
  s.mode = extra ? "extra" : "cz";
  s.left = revive ? 1 : Math.max(1, length + 1 - Math.max(1, game));
  clearZone(s);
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
    s.since = Math.min(s.since, activeCeiling(s) - s.left);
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

function atCeiling(s: GameState) {
  return s.mode === "cz" && s.since + 1 >= activeCeiling(s);
}

export const freezeColors = [
  "blue",
  "green",
  "red",
  "rainbow",
] as const satisfies readonly FreezeColor[];
export const freezeWins: Record<FreezeColor, number> = {
  blue: 0.05,
  green: 0.25,
  red: 0.5,
  rainbow: 1,
};
// Split the former yellow weight equally between blue and green. Their
// average win rate is 15%, preserving the overall success probability.
const plainColors = {
  cz: [0.54, 0.305, 0.125, 0.03],
  high: [0.5025, 0.3125, 0.14, 0.045],
  extra: [0.53, 0.31, 0.125, 0.035],
} as const;
const rareColors = [0, 0.5, 0.375, 0.125] as const;
// The chance of a freeze on the next lever. Rare roles always freeze, and so
// does the last game, which reveals the session's end.
const freezeRates = {
  cz: { miss: 0.3, small: 0.6 },
  high: { miss: 0.8, small: 1 },
  extra: { miss: 0.39, small: 0.52 },
} as const;
// A lost last game of wagakki can still come back with a rainbow.
export const reviveRate = 0.125;

// Adjust CZ success without changing the role or freeze-color draws.
const successWeights = [0.5, 0.955, 0.935, 0.935, 0.935, 0.94, 1, 1] as const;
function pickColor(weights: readonly number[], r: number): FreezeColor {
  for (const [i, weight] of weights.entries())
    if ((r -= weight) < 0) return freezeColors[i];
  return "rainbow";
}
function losingColor(s: GameState, r: number): FreezeColor {
  const weights =
    plainColors[s.mode === "extra" ? "extra" : s.high ? "high" : "cz"];
  const total = weights.slice(0, -1).reduce((a, b) => a + b, 0);
  return pickColor(weights.slice(0, -1), r * total);
}
function plainFreeze(s: GameState, role: Role, rng: Random) {
  const table = s.mode === "extra" ? "extra" : s.high ? "high" : "cz";
  const rate = freezeRates[table][role === "miss" ? "miss" : "small"];
  return rng() < rate * (s.setting === 0 ? 0.5 : 1)
    ? pickColor(plainColors[table], rng())
    : undefined;
}

// The role drawn on this lever decides the freeze of the next lever.
// That freeze reveals this game's result. The current freeze is unrelated.
export function freezeDraw(
  s: GameState,
  role: Role,
  rng: Random,
  preset?: CZPreset,
): { event: "pass" | ""; color?: FreezeColor; revive?: boolean } {
  const last = s.left === 1 || atCeiling(s);
  if (atCeiling(s)) return { event: "pass", color: "rainbow" };
  const result = preset?.result;
  if (result === "revive")
    return { event: "pass", color: "rainbow", revive: true };
  const weak = role === "cherry" || role === "melon" || role === "chance";
  const fixed = preset?.freeze;
  let color: FreezeColor | undefined;
  if (fixed && fixed !== "auto") color = fixed === "none" ? undefined : fixed;
  else if (role === "strong" || role === "middleCherry" || (weak && last))
    color = "rainbow";
  else if (weak) color = pickColor(rareColors, rng());
  else color = plainFreeze(s, role, rng);
  // A forced miss never picks the rainbow on its own. Only a chosen one wins.
  if (result === "miss" && color === "rainbow" && fixed !== "rainbow")
    color = "red";
  const won =
    color === "rainbow" ||
    (result === "now"
      ? true
      : result === "miss"
        ? false
        : !!color && rng() < freezeWins[color] * successWeights[s.setting]);
  if (
    !won &&
    (!result || result === "auto") &&
    s.mode === "extra" &&
    s.left === 1 &&
    rng() < reviveRate * successWeights[s.setting]
  )
    return { event: "pass", color: "rainbow", revive: true };
  // A forced success without a freeze still needs a cue on the next lever.
  if (won && !color) color = "rainbow";
  // The last game always freezes. A loss that drew none shows a losing color
  // so the success rate stays the same.
  if (last && !color) color = losingColor(s, rng());
  return { event: won ? "pass" : "", color };
}
