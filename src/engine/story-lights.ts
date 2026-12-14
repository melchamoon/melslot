import { storyRates } from "./st-trigger.ts";
import type { GameState, Hold } from "./types.ts";

const storyTotals = [2, 3, 4, 5] as const;
type Length = (typeof storyTotals)[number];
export const stages = [1, 2, 3, 4, 5] as const;

// Final colour shares, blue to rainbow. A lost story never reaches rainbow.
export const lossColours = [0.4, 0.3, 0.2, 0.1] as const;
export const winColours = [0.05, 0.15, 0.25, 0.4, 0.15] as const;
// Winning stories already know their colour, so their length only feeds
// the drama rank. Keep the original 100-cell draw for them.
const hitLengths = [18, 25, 30, 27] as const;

// A story that starts without a right can still win on each of its t
// turns. Draw the lengths so that the stories that stay lost end on
// blue, yellow, green and red at the loss shares above.
function missWeights(upgrade: number) {
  const raw = lossColours.map((p, i) => p / (1 - upgrade) ** (i + 2));
  const sum = raw.reduce((a, b) => a + b, 0);
  return raw.map((w) => w / sum);
}

export function storyLength(s: GameState, won: boolean, cell: number): Length {
  const weights = won
    ? hitLengths.map((n) => n / 100)
    : missWeights(storyRates(s).upgrade);
  let ticket = cell / 100;
  for (const [i, w] of weights.entries()) {
    ticket -= w;
    if (ticket < 0) return storyTotals[i] ?? 5;
  }
  return 5;
}

// Work in joint probabilities per ST spin, without sampling a role or
// changing a wager. Late wins come from open stories and can only raise
// the light, so give them colours first, from the longest story down.
// Stories won at the start fill the rest of each colour. A V always
// ends on the rainbow, so it stays out of these shares.
function lightTable(s: GameState) {
  const { miss, hit, upgrade } = storyRates(s);
  const weights = missWeights(upgrade);
  const late = weights.map((w, i) => miss * w * (1 - (1 - upgrade) ** (i + 2)));
  const total = hit + late.reduce((a, b) => a + b, 0);
  const room = winColours.map((p) => p * total);
  const lateShares = late.map(() => [0, 0, 0, 0, 0]);
  for (let i = late.length - 1; i >= 0; i--) {
    const open = room.map((r, c) => (c >= i ? Math.max(0, r) : 0));
    const sum = open.reduce((a, b) => a + b, 0);
    for (const [c, r] of open.entries()) {
      const share = sum ? r / sum : c === 4 ? 1 : 0;
      lateShares[i][c] = share;
      room[c] -= late[i] * share;
    }
  }
  // `hit` is the share of stories won at the start, without V.
  const free = room.map((r) => Math.max(0, r));
  const sum = free.reduce((a, b) => a + b, 0);
  const startShares = free.map((r) => (sum ? r / sum : 0));
  return { startShares, lateShares };
}

function pick(shares: readonly number[], ticket: number, floor = 0) {
  for (let c = floor; c < shares.length; c++) {
    ticket -= shares[c];
    if (ticket < 0) return stages[c];
  }
  return stages[shares.length - 1];
}

// The fraction inside a rank/length cell is uniform for either result.
// Couple the two possible endings using that same fraction. A later
// rewrite may raise the light, never take a light away or extend the ST.
export function storyLights(
  s: GameState,
  total: Length,
  hit: boolean,
  fraction: number,
): Pick<Hold, "peak" | "onWin"> {
  const { startShares, lateShares } = lightTable(s);
  if (hit) return { peak: pick(startShares, fraction) };
  const index = total - 2;
  return {
    peak: stages[index],
    onWin: pick(lateShares[index], fraction, index),
  };
}
