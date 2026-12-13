// node tools/story-rates.ts [stories per setting & section] [seed]
// Each trial starts a fresh ST at its first spin without temporary skills.
// Both instruments alternate. No flags, saved prizes or forced outcomes.
// Report by *last colour*, not by the count of games that displayed it.
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { initial, start, stop } from "../src/engine/game.ts";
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
    boosts: [0, 0],
    colors: Array.from({ length: 5 }, () => [0, 0]),
    lengths: Array.from({ length: 4 }, () => [0, 0]),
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
) {
  row.cuts[0][cut][hit]++;
  row.cuts[level][cut][hit]++;
  row.count++;
  row.hits += hit;
  row.rewrites += Number(rewritten);
  row.boosts[hit] += boosts;
  row.colors[level - 1][hit]++;
  row.lengths[length - 2][hit]++;
}

function summary(row: ReturnType<typeof tally>) {
  const rate = (a: number, b: number) =>
    b ? +((a / b) * 100).toFixed(3) : null;
  const wins = ([miss, hit]: number[]) => rate(hit, hit + miss);
  return {
    n: row.count,
    cuts: row.cuts.map((c) => c.map(wins)),
    won: rate(row.hits, row.count),
    rewrites: row.rewrites,
    appearance: row.colors.map(([m, h]) => rate(m + h, row.count)),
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
    if (!s.spin?.rush?.hold) continue;
    finish(s);
    const original = s.hold;
    assert(original?.total);
    let level = 0,
      boosts = 0,
      cut = -1;
    while (s.hold) {
      assert(start(s, "", random));
      const next = storyLevel(s);
      if (s.hold.left === 1)
        cut = ["none", "normal", "red"].indexOf(finalCut(s));
      assert(next >= level);
      if (next > level) boosts++;
      level = next;
      finish(s);
    }
    const hit = Number(!!s.verdict?.won);
    assert(hit || (!original.right && level < 5));
    assert(!original.guaranteed || level === 5);
    const rewrite = !!hit && !original.right;
    record(all, level, original.total, hit, boosts, rewrite, cut);
    if (!original.guaranteed)
      record(normal, level, original.total, hit, boosts, rewrite, cut);
  }
  return {
    phase,
    upper,
    setting,
    trials,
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
      previous: "2-5G",
      cuts: "all then each colour, ordered none/normal/red",
    }),
  );
  for (const [i, section] of sections.entries())
    for (const setting of [1, 2, 3, 4, 5, 6] as const) {
      const salt = seed ^ (setting << 24) ^ (i << 16) || 1;
      console.log(JSON.stringify(sampleStories(section, setting, count, salt)));
    }
}
