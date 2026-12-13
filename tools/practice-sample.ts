import { initial, start, stop, borrow } from "../src/engine/game.ts";
import { tapNote } from "../src/engine/attack.ts";
import { inPractice, hints, challenges } from "../src/engine/practice.ts";
import assert from "node:assert/strict";
const games = Number(process.argv[2] ?? 3000000);
const setting = ([1, 2, 3, 4, 5, 6] as const).find(
  (n) => n === Number(process.argv[3] ?? 1),
);
let seed = Number(process.argv[4] ?? 12511432);
assert(
  Number.isSafeInteger(games) &&
    games > 0 &&
    setting !== undefined &&
    Number.isInteger(seed),
);
const rng = () =>
  (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const s = initial();
s.setting = setting;
const counts = new Map<string, number[]>();
function count(key: string, win: boolean) {
  const pair = counts.get(key) ?? [0, 0];
  pair[0]++;
  if (win) pair[1]++;
  counts.set(key, pair);
}
let base = 0,
  boost = 0,
  enters = 0,
  rewrite = 0,
  firstMiss = 0,
  fails = 0,
  skip = 0,
  retry = 0;
for (let i = 0; i < games; i++) {
  while (s.attack) tapNote(s);
  borrow(s);
  const prev = s.cue;
  const normal = s.mode === "normal";
  if (normal || s.mode === "cz") base++;
  if (normal && s.boost && !prev) boost++;
  start(s, "", rng);
  const spin = s.spin!;
  for (const n of spin.nav ?? [0, 1, 2]) stop(s, n);
  if (!normal) continue;
  if (!prev && s.cue) {
    enters++;
    if (!s.cue.prize) firstMiss++;
  }
  if (prev?.course) {
    if (!prev.prize && (s.cue?.prize || s.mode === "cz")) rewrite++;
    if (prev.course.target === 8 && s.cue?.course?.target === 16) {
      if (inPractice(prev)) skip++;
      else retry++;
    }
    if (
      inPractice(prev) ||
      prev.left > 1 ||
      !["cz", "high", ""].includes(spin.event)
    )
      continue;
    const win = s.mode === "cz";
    if (!win) fails++;
    const label = prev.course.target + "G";
    count(label, win);
    count(challenges[prev.track][0], win);
    count(label + " " + challenges[prev.track][0], win);
    const top = Math.max(...prev.course.marks);
    count("最高 " + (hints[top] || "白"), win);
    const raises = prev.course.marks.filter(Boolean).length;
    count("発生 " + (raises >= 4 ? "4回以上" : raises + "回"), win);
  }
}
const fmt = (v: number) => Math.round(v * 100) / 100;
console.log(
  JSON.stringify({
    games,
    setting,
    base,
    cz: fmt(base / s.cz),
    at: fmt(base / s.at),
    boost: fmt((100 * boost) / base),
    enters,
    firstMiss,
    rewrite,
    skip,
    retry,
    fails,
  }),
);
for (const [key, [n, hit]] of [...counts.entries()].sort(([a], [b]) =>
  a.localeCompare(b, "ja", { numeric: true }),
))
  console.log(key, n, hit, fmt((hit / n) * 100) + "%");
