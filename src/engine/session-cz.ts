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
// Recolour the settled final result without changing any role, success or
// revival draw. Rainbow awards keep their original guaranteed route.
const zeroFinalColors = {
  cz: {
    win: [0.233384, 0.306647, 0.459969],
    miss: [0.862286, 0.080707, 0.057007],
  },
  high: {
    win: [0.053073, 0.347206, 0.599721],
    miss: [0.582646, 0.230153, 0.187201],
  },
  extra: {
    win: [0.025495, 0.325699, 0.648806],
    miss: [0.760032, 0.125338, 0.11463],
  },
};
function finalColor(s: GameState, won: boolean, r: number): FreezeColor {
  const table = s.mode === "extra" ? "extra" : s.high ? "high" : "cz";
  const weights =
    s.setting === 0
      ? zeroFinalColors[table]
      : { win: [0.1, 0.3, 0.6], miss: [0.45, 0.3, 0.25] };
  // The last bucket is red even at a floating-point interval boundary.
  const [blue, green] = weights[won ? "win" : "miss"];
  return r < blue ? "blue" : r < blue + green ? "green" : "red";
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
  const fixed = preset?.freeze;
  const ceilingOnly =
    s.setting === 0 &&
    s.mode === "cz" &&
    (!result || result === "auto") &&
    fixed !== "rainbow";
  if (result === "revive")
    return { event: "pass", color: "rainbow", revive: true };
  const weak = role === "cherry" || role === "melon" || role === "chance";
  let color: FreezeColor | undefined;
  if (fixed && fixed !== "auto") color = fixed === "none" ? undefined : fixed;
  else if (role === "strong" || role === "middleCherry" || (weak && last))
    color = "rainbow";
  else if (weak) color = pickColor(rareColors, rng());
  else color = plainFreeze(s, role, rng);
  // A forced miss or a ceiling-only CZ cannot announce a natural rainbow.
  if (
    (ceilingOnly || result === "miss") &&
    color === "rainbow" &&
    fixed !== "rainbow"
  )
    color = "red";
  const chance = color ? freezeWins[color] * successWeights[s.setting] : 0;
  let outcomeRoll: number | undefined;
  const won =
    !ceilingOnly &&
    (color === "rainbow" ||
      (result === "now"
        ? true
        : result === "miss"
          ? false
          : !!color && (outcomeRoll = rng()) < chance));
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
  if (
    last &&
    color !== "rainbow" &&
    (s.setting === 0 || s.mode === "extra") &&
    (!fixed || fixed === "auto") &&
    (!result || result === "auto")
  ) {
    // Conditional on the result, the unused part of the winning roll is
    // uniform. Reuse it so the recolouring consumes no extra game draw.
    const roll =
      outcomeRoll === undefined
        ? rng()
        : won
          ? outcomeRoll / chance
          : (outcomeRoll - chance) / (1 - chance);
    color = finalColor(s, won, roll);
  } else if (last && !color) color = losingColor(s, rng());
  return { event: won ? "pass" : "", color };
}
