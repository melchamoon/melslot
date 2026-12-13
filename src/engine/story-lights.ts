import { storyRates } from "./st-trigger.ts";
import type { GameState, Hold, StoryLevel } from "./types.ts";

type Length = NonNullable<Hold["total"]>;

// Keep the existing duration draws, including the original order of the
// 100 cells. Lights cannot go backwards after the last build beat.
const lengths = [
  { total: 2, hit: 18, miss: 50, fades: [70, 23, 5, 2] },
  { total: 3, hit: 25, miss: 30, fades: [0, 55, 30, 15] },
  { total: 4, hit: 30, miss: 15, fades: [0, 0, 60, 40] },
  { total: 5, hit: 27, miss: 5, fades: [0, 0, 0, 100] },
] as const;
const targets = [0.03, 0.1, 0.2, 0.5] as const;
export const stages = [1, 2, 3, 4, 5] as const;

export function storyLength(won: boolean, cell: number): Length {
  for (const row of lengths) {
    cell -= won ? row.hit : row.miss;
    if (cell < 0) return row.total;
  }
  return 5;
}

// Work in joint probabilities per ST spin, without sampling a role or
// changing a wager. A story that starts without a right can still win on
// each of its t turns, including the closing lever. A V starts at rainbow
// certainty and is not part of the ordinary winning pool.
function lightTable(s: GameState) {
  const { hit, miss, upgrade } = storyRates(s);
  const losses = [0, 0, 0, 0];
  const rows = lengths.map(({ total, hit: h, miss: m, fades }) => {
    const open = (miss * m) / 100;
    const lost = open * (1 - upgrade) ** total;
    const won = (hit * h) / 100 + open - lost;
    for (const [i, percent] of fades.entries())
      losses[i] += (lost * percent) / 100;
    return { won, left: won, shares: [0, 0, 0, 0] };
  });
  // For conditional expectation p, assign p/(1-p) winners per loser at
  // this colour. Favour short stories for lower peaks so that rainbow
  // usually follows a long build. Reserve a quarter proportionally to
  // keep both endings possible across the compatible lengths.
  for (const [i, p] of targets.entries()) {
    const eligible = rows.slice(0, i + 1);
    const available = eligible.reduce((n, r) => n + r.left, 0);
    if (!available) continue;
    const need = Math.min(available, (losses[i] * p) / (1 - p));
    const share = (0.25 * need) / available;
    let first = need * 0.75;
    for (const row of eligible) {
      const common = row.left * share;
      const extra = Math.min(row.left - common, first);
      first -= extra;
      row.left -= common + extra;
      row.shares[i] = (common + extra) / row.won;
    }
  }
  return rows;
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
  const index = total - 2;
  const { shares } = lightTable(s)[index];
  let onWin: StoryLevel = 5;
  let ticket = fraction;
  for (const [i, rate] of shares.entries()) {
    ticket -= rate;
    if (ticket < 0) {
      onWin = stages[i];
      break;
    }
  }
  if (hit) return { peak: onWin };
  ticket = fraction * 100;
  for (const [i, percent] of lengths[index].fades.entries()) {
    ticket -= percent;
    if (ticket < 0) {
      const peak = stages[i];
      return { peak, onWin: onWin < peak ? peak : onWin };
    }
  }
  return { peak: 4, onWin: 5 };
}
