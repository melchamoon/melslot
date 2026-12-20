// node tools/story-rates.ts [stories per setting & section] [seed]
// Each trial starts a fresh ST at its first spin without temporary skills.
// Both instruments alternate. No flags, saved prizes or forced outcomes.
// Report by *last colour*, not by the count of games that displayed it.
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { initial, start, stop } from "../src/engine/game.ts";
import { triggerRates } from "../src/engine/draw-role.ts";
import { storyStopCut } from "../src/engine/sound-cues.ts";
import { moveRim, storyLevel } from "../src/engine/hold-story.ts";
import { stages } from "../src/engine/story-lights.ts";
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
    cuts: Array.from({ length: stages.length + 1 }, () =>
      Array.from({ length: 9 }, () => [0, 0]),
    ),
    count: 0,
    hits: 0,
    normalCuts: 0,
    normalWins: 0,
    red: 0,
    redWins: 0,
    revivals: 0,
    revivalWins: 0,
    revivalColors: [0, 0, 0],
    ultimate: 0,
    rewrites: 0,
    overturns: 0,

    boosts: [0, 0],
    colors: Array.from({ length: stages.length }, () => [0, 0]),
    // Wins on the failure card's game, by the colour the story closed on.
    late: Array.from({ length: stages.length }, () => 0),
    durations: [0, 0, 0, 0, 0],
    lengths: Array.from({ length: 3 }, () => [0, 0]),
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
  const index = stages.findIndex((stage) => stage === level);
  assert(index >= 0);
  row.cuts[index + 1][cut][hit]++;
  row.count++;
  row.hits += hit;
  row.rewrites += Number(rewritten);
  row.overturns += Number(overturn);
  if (overturn) row.late[index]++;
  assert.equal(length, planned);
  row.boosts[hit] += boosts;
  row.colors[index][hit]++;
  row.lengths[length - 2][hit]++;
}

function summary(row: ReturnType<typeof tally>) {
  const rate = (a: number, b: number) =>
    b ? +((a / b) * 100).toFixed(3) : null;
  const wins = ([miss, hit]: number[]) => rate(hit, hit + miss);
  return {
    n: row.count,
    normalCuts: row.normalCuts,
    normalWins: row.normalWins,
    normalWin: rate(row.normalWins, row.normalCuts),
    noCutWin: rate(
      row.hits - row.normalWins - row.redWins,
      row.count - row.normalCuts - row.red,
    ),
    red: row.red,
    redWins: row.redWins,
    redWin: rate(row.redWins, row.red),
    revival: rate(row.revivals, row.count),
    revivalShare: rate(row.revivalWins, row.hits),
    revivalWin: rate(row.revivalWins, row.revivals),
    revivalColors: row.revivalColors.map((n) => rate(n, row.revivals)),
    ultimate: row.ultimate,
    cuts: row.cuts.map((c) => c.map(wins)),
    won: rate(row.hits, row.count),
    initialWins: row.hits - row.rewrites,
    rewrites: row.rewrites,
    overturns: row.overturns,

    durations: row.durations,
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
  for (const index of [0, 1, 2].slice(s.spin?.stopped.length))
    assert(stop(s, index));
  return s.hold;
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
  // A separate stream keeps all game draws identical to the baseline.
  let visual = seed >>> 0;
  function cutRoll() {
    visual = (Math.imul(1664525, visual) + 1013904223) >>> 0;
    return visual / 2 ** 32;
  }
  let chargeSeed = seed >>> 0;
  const chargeRoll = () => {
    chargeSeed = (Math.imul(22695477, chargeSeed) + 1) >>> 0;
    return chargeSeed / 2 ** 32;
  };
  const charge = { stops: 0, upgrades: 0, white: 0, red: 0, redWins: 0 };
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
    let color: "normal" | "red" | undefined;
    let chargeReds = 0;
    let length = 0,
      level = 0,
      boosts = 0,
      cut = -1;
    while (s.hold) {
      assert(start(s, "", random));
      const next = storyLevel(s);
      length++;
      assert(length <= 4);
      if (s.spin?.rush?.final) {
        assert.equal(s.hold.left, 1);
        assert.equal(length, s.hold.total);
        assert(stop(s, 0));
        const first = storyStopCut(s, cutRoll)?.color;
        assert(first !== "rainbow" && first !== "white");
        color = first;
        cut = (s.hold.move ?? 0) - 1;
      } else {
        assert(stop(s, 0));
        const cue = storyStopCut(s, chargeRoll);
        charge.stops++;
        if (length < planned - 1) charge.upgrades++;
        else assert(!cue);
        if (cue?.color === "white") charge.white++;
        if (cue?.color === "red") chargeReds++;
      }
      assert(next >= level);
      if (next > level) boosts++;
      level = next;
      finish(s);
    }
    // The failure card's game still belongs to the story and can win.
    const overturn = !!s.rematch;
    let retry: GameState["hold"] = null;
    if (overturn) {
      assert.equal(s.verdict?.won, false);
      assert(start(s, "", random));
      retry = finish(s);
    }
    if (retry) {
      assert(retry.pursuit);
      assert(start(s, "", random));
      assert(stop(s, 0));
      const revivalCut = storyStopCut(s, cutRoll);
      assert.equal(revivalCut?.color, retry.move === 9 ? "rainbow" : "red");
      assert.equal(revivalCut?.sound, "hotCut");
      finish(s);
      assert(!s.rematch);
      assert(s.verdict?.won);
      for (const row of guaranteed ? [all] : [all, normal]) {
        row.revivals++;
        row.revivalWins++;
        row.revivalColors[moveRim(retry) - 3]++;
        row.ultimate += Number(retry.move === 9);
      }
    }
    const hit = Number(!!s.verdict?.won || s.bonusNotice?.kind === "judge");
    charge.red += chargeReds;
    charge.redWins += chargeReds * hit;
    if (color === "normal") {
      for (const row of guaranteed ? [all] : [all, normal]) {
        row.normalCuts++;
        row.normalWins += hit;
      }
    }
    if (color === "red") {
      for (const row of guaranteed ? [all] : [all, normal]) {
        row.red++;
        row.redWins += hit;
      }
    }
    assert(cut >= 0);
    assert(hit || !initiallyWon);
    assert(level >= 1 && level <= (planned === 4 ? 4 : 3));
    const rewrite = !!hit && !initiallyWon;
    assert(length >= planned && (rewrite || length === planned));
    const late = overturn && !!hit && !initiallyWon;
    const duration = length + (retry ? 2 : 0);
    all.durations[duration - 2]++;
    if (!guaranteed) normal.durations[duration - 2]++;
    record(all, level, length, hit, boosts, rewrite, cut, planned, late);
    if (!guaranteed)
      record(normal, level, length, hit, boosts, rewrite, cut, planned, late);
  }
  return {
    phase,
    upper,
    setting,
    trials,
    charge,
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
      colors: ["blue", "green", "red"],
      previous: "win rates by completed length (2-4G)",
      lengths: "counts through first attack (2-4G)",
      durations: "counts through last attack including revival (2-6G)",
      cuts: "all then each colour, ordered by technique 1–9",
    }),
  );
  for (const [i, section] of sections.entries())
    for (const setting of [1, 2, 3, 4, 5, 6] as const) {
      const salt = seed ^ (setting << 24) ^ (i << 16) || 1;
      console.log(JSON.stringify(sampleStories(section, setting, count, salt)));
    }
}
