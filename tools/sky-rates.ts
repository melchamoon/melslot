// node tools/sky-rates.ts [zones] [seed]
// Plays STAR MINE by itself, with the roles of setting 6. Reports the totals
// and how often each colour under the lever keeps its promise.
import assert from "node:assert/strict";
import { drawRole } from "../src/engine/draw-role.ts";
import { drawTurn, openSky, stopTurn, sum } from "../src/engine/sky.ts";

const zones = Number(process.argv[2] ?? 1_000_000);
let seed = Number(process.argv[3] ?? 131071);
assert(Number.isSafeInteger(zones) && zones > 0, "回数は正の整数です");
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
const palette = () => Array.from({ length: 5 }, () => ({ shown: 0, kept: 0 }));

const totals: number[] = [];
// Red and rainbow announce a shell of 100 or more while the tubes are loaded,
// and a closing shell of 250 or more when they fire.
const colours = { load: palette(), fire: palette() };
let games = 0,
  returned = 0,
  rich = 0,
  quiet = 0;
for (let i = 0; i < zones; i++) {
  const a = openSky();
  let back = false;
  for (let done = false; !done;) {
    const encore = a.games > 3;
    drawTurn(a, drawRole("normal", random(), 6), random);
    const { turn } = a;
    assert(turn);
    const { load, heat, gains, returns } = turn;
    const kept = load ? Math.max(...load) >= 100 : gains[3][0] >= 250;
    if (!encore) {
      const colour = colours[load ? "load" : "fire"][heat];
      colour.shown++;
      if (kept) colour.kept++;
      if (kept && !load) {
        rich++;
        if (heat < 2) quiet++;
      }
    }
    back ||= returns;
    for (const reel of [0, 1, 2]) done = stopTurn(a, reel, reel + 1);
    games++;
  }
  if (back) returned++;
  totals.push(a.value);
}
totals.sort((x, y) => x - y);
const at = (part: number) => totals[Math.floor(zones * part)];
const over = (value: number) =>
  share(totals.filter((n) => n > value).length, zones);
const report = (list: ReturnType<typeof palette>) =>
  list.map(({ shown, kept }) => ({
    shown: share(shown, sum(list.map((colour) => colour.shown))),
    kept: share(kept, shown),
  }));
console.log(
  JSON.stringify(
    {
      zones,
      average: +(sum(totals) / zones).toFixed(2),
      lowest: totals[0],
      atLowest: share(totals.filter((n) => n === totals[0]).length, zones),
      median: at(0.5),
      top10: at(0.9),
      top5: at(0.95),
      top1: at(0.99),
      over550: over(550),
      highest: totals[zones - 1],
      games: +(games / zones).toFixed(2),
      returned: share(returned, zones),
      // Closing shells of 250 or more that no strong colour announced.
      quiet: share(quiet, rich),
      load: report(colours.load),
      fire: report(colours.fire),
    },
    null,
    2,
  ),
);
