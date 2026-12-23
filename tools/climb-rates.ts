// node tools/climb-rates.ts [flights] [setting] [seed]
// Flies DUAL DRIVE by itself, with the roles of one setting. Reports the
// totals, the last stage and how often each colour under the lever keeps its
// promise.
import assert from "node:assert/strict";
import {
  climbGames,
  climbTop,
  drawClimb,
  flyOn,
  openClimb,
} from "../src/engine/climb.ts";
import { commonBellShare, drawRole } from "../src/engine/draw-role.ts";
import { lotteryRole } from "../src/engine/rules.ts";
import { sum } from "../src/engine/sky.ts";
import type { Setting } from "../src/engine/types.ts";

const flights = Number(process.argv[2] ?? 1_000_000);
const setting = Number(process.argv[3] ?? 1);
let seed = Number(process.argv[4] ?? 131071);
assert(Number.isSafeInteger(flights) && flights > 0, "回数は正の整数です");
const isSetting = (value: number): value is Setting =>
  Number.isInteger(value) && value >= 0 && value <= 7;
assert(isSetting(setting), "設定は0〜7です");
assert(
  Number.isInteger(seed) && seed > 0 && seed <= 0x7fffffff,
  "シードは1〜2147483647です",
);
function random() {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return (seed >>> 0) / 2 ** 32;
}
const share = (part: number, whole: number) =>
  whole ? +((part / whole) * 100).toFixed(2) : null;

const totals: number[] = [];
const reached = Array<number>(climbTop + 1).fill(0);
// A colour keeps its promise when they climb, or when one stop adds 100
// medals or more. On the moon the whole game has to add 200.
const sky = Array.from({ length: 5 }, () => ({ shown: 0, kept: 0 }));
const moon = structuredClone(sky);
let games = 0,
  returned = 0;
for (let i = 0; i < flights; i++) {
  const climb = openClimb();
  let left = climbGames,
    total = 0,
    back = false;
  for (let over = false; !over;) {
    const role = lotteryRole({
      role: drawRole(random(), setting),
      common: random() < commonBellShare(setting),
    });
    const { stage } = climb;
    const turn = drawClimb(climb, left, role, random);
    const { gains, heat, rise, ends, returns } = turn;
    climb.turn = turn;
    left = flyOn(climb, left);
    total += sum(gains);
    over = ends && !returns;
    back ||= returns;
    const top = stage === climbTop;
    const colour = (top ? moon : sky)[heat];
    colour.shown++;
    const kept = top ? sum(gains) >= 200 : rise || Math.max(...gains) >= 100;
    if (kept) colour.kept++;
  }
  games += climb.games;
  if (back) returned++;
  reached[climb.stage]++;
  totals.push(total);
}
totals.sort((x, y) => x - y);
const at = (part: number) => totals[Math.floor(flights * part)];
const report = (list: typeof sky) =>
  list.map(({ shown, kept }) => ({
    shown: share(shown, sum(list.map((colour) => colour.shown))),
    kept: share(kept, shown),
  }));
console.log(
  JSON.stringify(
    {
      flights,
      setting,
      average: +(sum(totals) / flights).toFixed(1),
      lowest: totals[0],
      low10: at(0.1),
      median: at(0.5),
      top10: at(0.9),
      top5: at(0.95),
      top1: at(0.99),
      highest: totals[flights - 1],
      games: +(games / flights).toFixed(2),
      returned: share(returned, flights),
      // From the first stage to the moon.
      reached: reached.slice(1).map((count) => share(count, flights)),
      sky: report(sky),
      moon: report(moon),
    },
    null,
    2,
  ),
);
