// node tools/story-rates.ts [stories per setting & section] [seed]
// Each trial starts a fresh ST at its first spin without temporary skills.
// Both instruments alternate. No flags, saved prizes or forced outcomes.
// Report by *last colour*, not by the count of games that displayed it.
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { initial, start, stop } from "../src/engine/game.ts";
import { triggerRates } from "../src/engine/draw-role.ts";
import { finalCut, storyLevel } from "../src/engine/hold-story.ts";
import type { GameState, Setting } from "../src/engine/types.ts";

export const sections = [
  ["intro", 20, false],
  ["main", 50, false],
  ["main", 50, true],
  ["st", 10, false],
  ["st", 10, true],
] as const;

function tally() {
  return {
    cuts: Array.from({ length: 6 }, () =>
      Array.from({ length: 3 }, () => [0, 0]),
    ),
    count: 0,
    hits: 0,
    rewrites: 0,
    overturns: 0,
    rainbowRewrites: 0,
    extended: 0,
    boosts: [0, 0],
    colors: Array.from({ length: 5 }, () => [0, 0]),
    // Wins on the failure card's game, by the colour the story closed on.
    late: Array.from({ length: 5 }, () => 0),
    lengths: Array.from({ length: 5 }, () => [0, 0]),
  };
}

function record(
  row: ReturnType<typeof tally>,
  level: number,
  length: number,
  hit: number,
  boosts: number,
  rewritten: boolean,
  cut: number,
  planned: number,
  overturn = false,
) {
  row.cuts[0][cut][hit]++;
  row.cuts[level][cut][hit]++;
  row.count++;
  row.hits += hit;
  row.rewrites += Number(rewritten);
  row.overturns += Number(overturn);
  if (overturn) row.late[level - 1]++;
  if (rewritten && level === 5) row.rainbowRewrites++;
  if (length > planned) row.extended++;
  row.boosts[hit] += boosts;
  row.colors[level - 1][hit]++;
  row.lengths[length - 2][hit]++;
}

function summary(row: ReturnType<typeof tally>) {
  assert.deepEqual(row.colors, row.lengths);
  const rate = (a: number, b: number) =>
    b ? +((a / b) * 100).toFixed(3) : null;
  const wins = ([miss, hit]: number[]) => rate(hit, hit + miss);
  return {
    n: row.count,
    cuts: row.cuts.map((c) => c.map(wins)),
    won: rate(row.hits, row.count),
    initialWins: row.hits - row.rewrites,
    rewrites: row.rewrites,
    overturns: row.overturns,
    rainbowRewrites: row.rainbowRewrites,
    extended: row.extended,
    lengths: row.lengths.map(([m, h]) => m + h),
    appearance: row.colors.map(([m, h]) => rate(m + h, row.count)),
    lossShares: row.colors.map(([m]) => rate(m, row.count - row.hits)),
    winShares: row.colors.map(([, h]) => rate(h, row.hits)),
    // The colour targets plan the wins decided by the closing game.
    closingShares: row.colors.map(([, h], i) =>
      rate(h - row.late[i], row.hits - row.overturns),
    ),
    expectation: row.colors.map(wins),
    previous: row.lengths.map(wins),
    meanUpWin: row.hits ? +(row.boosts[1] / row.hits).toFixed(3) : null,
    meanUpLoss:
      row.hits === row.count
        ? null
        : +(row.boosts[0] / (row.count - row.hits)).toFixed(3),
  };
}

function finish(s: GameState) {
  for (const index of [0, 1, 2]) assert(stop(s, index));
}

export function sampleStories(
  [phase, left, upper]: (typeof sections)[number],
  setting: Setting,
  count: number,
  seed: number,
) {
  function random() {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  }
  const all = tally();
  const normal = tally();
  let trials = 0;
  while (all.count < count) {
    const s = initial();
    s.mode = "rush";
    s.phase = phase;
    s.left = left;
    s.upper = upper;
    s.setting = setting;
    s.track = trials++ % 2 ? "drum" : "guitar";
    assert(start(s, "", random));
    // Draws that do not convert never reach the statistics below. Check
    // those first, independently of the story selection thresholds.
    if (phase === "st") {
      assert(s.spin);
      const triggered = Object.hasOwn(triggerRates, s.spin.role);
      assert.equal(!!s.spin.rush?.hold, triggered, s.spin.role);
    }
    if (!s.spin?.rush?.hold) continue;
    finish(s);
    const original = s.hold;
    assert(original?.total);
    const planned = original.total;
    const initiallyWon = !!original.right;
    const guaranteed = !!original.guaranteed;
    if (guaranteed) assert(initiallyWon);
    let length = 0,
      level = 0,
      boosts = 0,
      cut = -1;
    while (s.hold) {
      assert(start(s, "", random));
      const next = storyLevel(s);
      length++;
      assert(length <= 6);
      if (s.spin?.rush?.final) {
        assert.equal(s.hold.left, 1);
        assert.equal(length, s.hold.total);
        assert.equal(next, length - 1);
        assert.equal(next, level);
        cut = ["none", "normal", "red"].indexOf(finalCut(s));
      } else {
        // Every non-final step shows exactly its own colour, in order.
        // Count actual levers: even a last-moment rewrite can add beats.
        assert.equal(next, length);
        assert.equal(next, level + 1);
      }
      if (next > level) boosts++;
      level = next;
      finish(s);
    }
    // The failure card's game still belongs to the story and can win.
    const overturn = !!s.rematch;
    if (overturn) {
      assert.equal(s.verdict?.won, false);
      assert(start(s, "", random));
      finish(s);
    }
    const hit = Number(!!s.verdict?.won);
    assert(cut >= 0);
    assert(hit || (!initiallyWon && level < 5));
    const rewrite = !!hit && !initiallyWon;
    assert(length >= planned && (rewrite || length === planned));
    const late = overturn && !!hit;
    record(all, level, length, hit, boosts, rewrite, cut, planned, late);
    if (!guaranteed)
      record(normal, level, length, hit, boosts, rewrite, cut, planned, late);
  }
  return {
    phase,
    upper,
    setting,
    trials,
    guaranteed: all.count - normal.count,
    all: summary(all),
    normal: summary(normal),
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const count = Number(process.argv[2] ?? 100_000);
  const seed = Number(process.argv[3] ?? 0x4d454c43);
  assert(
    Number.isSafeInteger(count) &&
      count > 0 &&
      Number.isInteger(seed) &&
      seed > 0 &&
      seed <= 0xffffffff,
  );
  console.log(
    JSON.stringify({
      seed,
      count,
      colors: ["blue", "yellow", "green", "red", "rainbow"],
      previous: "win rates by completed length (2-6G)",
      lengths: "completed story counts (2-6G)",
      cuts: "all then each colour, ordered none/normal/red",
    }),
  );
  for (const [i, section] of sections.entries())
    for (const setting of [1, 2, 3, 4, 5, 6] as const) {
      const salt = seed ^ (setting << 24) ^ (i << 16) || 1;
      console.log(JSON.stringify(sampleStories(section, setting, count, salt)));
    }
}
