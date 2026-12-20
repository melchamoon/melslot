import assert from "node:assert/strict";
import { test } from "node:test";
import { initial, start, stop } from "../src/engine/game.ts";
import { decideJudge } from "../src/engine/live-judge.ts";
import { period, strips } from "../src/engine/reels.ts";
import type { Role } from "../src/engine/types.ts";

// Read the physical strips, not symbolAt, winningRows, completeReels or the
// examples' cached lighting. Row numbers start at the top. The payout table
// allows only one of these shapes per normal spin, including a replay.
const size = 20;
const orders = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
];
const pay = {
  bell: 15,
  common: 15,
  replay: 0,
  cherry: 2,
  middleCherry: 15,
  chance: 1,
  strong: 1,
  melon: 5,
  miss: 0,
};
type Paid = keyof typeof pay;
// The hidden premium role is drawn only by DUAL DRIVE, never forced.
type Draw = Exclude<Role, "premium"> | "common";
const draws = pay satisfies Record<Draw, number>;
function isDraw(key: string): key is Draw {
  return Object.hasOwn(draws, key);
}
function isPaid(key: Draw): key is Paid {
  return Object.hasOwn(pay, key);
}
const paths = [
  [0, 0, 0],
  [1, 1, 1],
  [2, 2, 2],
  [0, 1, 2],
  [2, 1, 0],
];

function windowOn(reel: number, center: number) {
  const row = strips[reel];
  return [
    row[(center + size - 1) % size],
    row[center],
    row[(center + 1) % size],
  ];
}

function patterns(centers: number[]) {
  const [left, middle, right] = centers.map((p, i) => windowOn(i, p));
  const seen: string[] = [];
  if (left[2] === 2) seen.push("cherry");
  if (left[1] === 2) seen.push("middleCherry");
  for (const [n, [a, b, c]] of paths.entries()) {
    const x = left[a],
      y = middle[b],
      z = right[c];
    if (x === 5 && y === 5 && z === 5 && n === 3 && left[1] === 2) continue;
    else if (x === 1 && y === 1 && z === 1 && n === 0) seen.push("bell");
    else if (x === 1 && y === 1 && z === 1 && n === 3) seen.push("common");
    else if (
      x === 4 &&
      y === 4 &&
      n === 3 &&
      (z === 4 || (z === 0 && centers[2] === 7))
    )
      seen.push("melon");
    else if (x === 6 && y === 6 && z === 6 && n === 1) seen.push("replay");
    else if (x === 6 && y === 6 && z === 7 && n === 1) seen.push("chance");
    else if (x === 6 && y === 6 && z === 7) seen.push("strong");
    else if (x === 7 && y === 7 && z === 7 && n === 1) seen.push("session");
    else if (x === 0 && y === 0 && z === 0 && n === 1) seen.push("red");
    else if (x === 0 && y === 0 && z === 0 && n >= 3) seen.push("diagonal");
    else if (x === 3 && y === 3 && z === 3 && n === 1) seen.push("blue");
    // An extra straight line looks like a win even where it is unpaid.
    // Include the old centre bell/melon/BAR shape.
    else if ((x === y && y === z) || (n === 1 && x === 1 && y === 4 && z === 5))
      seen.push(`unexpected ${x}${y}${z} on line ${n}`);
  }
  if (seen.includes("strong") && seen.includes("cherry"))
    seen.splice(seen.indexOf("cherry"), 1);
  return seen.join("+") || "miss";
}

const phases = Array.from({ length: size ** 3 }, (_, i) => [
  Math.floor(i / (size * size)),
  Math.floor(i / size) % size,
  i % size,
]);
const visible = phases.map(patterns);
const key = ([a, b, c]: number[]) => (a * size + b) * size + c;

function reachable(reel: number, origin: number, row: number, target: number) {
  return strips[reel].some(
    (id, i) =>
      (id === target || (target === 4 && reel === 2 && i === 8)) &&
      (origin + row - i + size) % size <= 4,
  );
}

function expected(
  flag: Draw,
  order: number[],
  nav: number[] | undefined,
  from: number[],
): Paid {
  if (nav?.some((reel, k) => order[k] !== reel)) return "miss";
  if (flag === "cherry" && !reachable(0, from[0], 0, 5)) return "miss";
  if (flag === "middleCherry" && !reachable(0, from[0], 0, 2)) return "miss";
  if (flag === "melon" && !from.every((p, i) => reachable(i, p, i - 1, 4)))
    return "miss";
  return isPaid(flag) ? flag : "miss";
}

await test("旧出目の重複とスイカこぼし時の見かけの揃いを配列だけで識別できる", () => {
  assert.deepEqual(
    strips.map((s) => s.length),
    [20, 20, 20],
  );
  assert.equal(patterns([16, 11, 3]), "strong");
  assert.equal(patterns([10, 9, 11]), "bell");
  assert.equal(patterns([19, 9, 11]), "strong");
  assert.equal(patterns([14, 14, 7]), "melon");
  assert.equal(patterns([14, 14, 5]), "miss");
});

await test("中段チェリーの左下も含め、下段と右上がりのスイカ3個を見逃さない", () => {
  assert.deepEqual(windowOn(0, 17), [5, 2, 4]);
  assert.equal(patterns([17, 12, 0]), "middleCherry");
  assert.equal(patterns([17, 12, 12]), "middleCherry");
  assert.equal(patterns([17, 13, 12]), "middleCherry+unexpected 444 on line 2");
  assert.equal(patterns([17, 14, 4]), "middleCherry+unexpected 444 on line 4");
});

await test("中段チェリーで中リールのBARを取りこぼしても、別の入賞形を作らず15枚", () => {
  const s = initial();
  assert(start(s, "middleCherry", () => 0.9));
  stop(s, 0);
  stop(s, 1);
  // Simulate a wrong second stop. The usual right stop at 12 would now
  // make three melons on the bottom row, even though that line pays zero.
  s.positions[1] = 13;
  s.centers[1] = s.spin!.centers[1] = strips[1][13];
  stop(s, 2);
  assert.equal(patterns(s.positions), "middleCherry");
  assert.equal(s.lastRole, "middleCherry");
  assert.equal(s.pay, pay.middleCherry);
});

await test("初期表示の5ラインは入賞形も右下がりのリプレイ・リプレイ・セッション柄も含まない", () => {
  assert.equal(patterns([6, 0, 11]), "strong");
  assert.equal(patterns([6, 0, 10]), "miss");
  const fresh = initial();
  assert.equal(patterns(fresh.positions), "miss");
  assert.deepEqual(
    fresh.centers,
    fresh.positions.map((p, i) => strips[i][p]),
  );
  assert.equal(fresh.lastRole, "");
  assert.equal(fresh.pay, 0);
  assert.equal(fresh.replay, false);
});

await test("全役を6押し順×各20コマで精算し、停止図柄・配当・再遊技を独立に照合", (t) => {
  const failures = new Map<string, { count: number; example: unknown }>();
  let checked = 0,
    badPayments = 0;
  function scan(flag: Draw, navIndex?: number) {
    const nav = navIndex === undefined ? undefined : orders[navIndex];
    const roll = navIndex === undefined ? 0.9 : (navIndex + 0.5) / 6;
    const rng = () => roll;
    let paid = 0,
      missed = 0;
    for (const order of orders)
      for (const from of phases) {
        const s = initial();
        if (nav) {
          s.mode = "bonus";
          s.bonusType = "opening";
          s.left = 100;
        }
        const before = s.coins;
        start(s, flag, rng);
        const spin = s.spin!;
        if (
          spin.role !== (flag === "common" ? "bell" : flag) ||
          !!spin.common !== (flag === "common") ||
          (nav ? !spin.nav || nav.some((i, k) => spin.nav![k] !== i) : spin.nav)
        ) {
          assert.fail(`Wrong test setup: ${flag}/${navIndex}`);
        }
        // Give each reel a different turn so every combination of phases is
        // reached in order from the game's real starting positions.
        for (let k = 0; k < 3; k++) {
          const i = order[k];
          const gap = (s.positions[i] - from[i] + size) % size;
          stop(s, i, ((k * size + gap) * period) / size);
          assert(
            (from[i] - s.positions[i] + size) % size <= 4,
            `${flag} reel ${i}: ${from[i]} -> ${s.positions[i]}`,
          );
        }
        const target = expected(flag, order, nav, from);
        if (flag === "middleCherry" && target === "middleCherry") {
          for (const i of [1, 2])
            if (reachable(i, from[i], i - 1, 5))
              assert.equal(
                strips[i][(s.positions[i] + i - 1 + size) % size],
                5,
              );
        }
        const shown = visible[key(s.positions)];
        const coins = pay[target];
        if (target === "miss") missed++;
        else paid++;
        const wrongAward =
          s.pay !== coins ||
          s.totalOut !== coins ||
          s.coins !== before - 3 + coins ||
          s.replay !== (target === "replay");
        if (wrongAward) badPayments++;
        if (
          shown !== target ||
          s.lastRole !== (target === "common" ? "bell" : target) ||
          wrongAward ||
          s.games !== 1
        ) {
          const issue = `${flag} expected ${target}, saw ${shown} / ${s.lastRole} / ${s.pay}`;
          const first = failures.get(issue) ?? {
            count: 0,
            example: { order, nav, from, positions: s.positions },
          };
          first.count++;
          failures.set(issue, first);
        }
        checked++;
      }
    if (
      flag === "cherry" ||
      flag === "middleCherry" ||
      flag === "melon" ||
      flag === "strong" ||
      nav
    )
      t.diagnostic(
        `${flag}${nav ? " " + nav.join("") : ""} expected ${paid}, blank ${missed}`,
      );
  }
  for (const flag of Object.keys(draws)) if (isDraw(flag)) scan(flag);
  for (const i of orders.keys()) scan("bell", i);
  t.diagnostic(
    `${checked} spins, ${badPayments} incorrect payouts/replays, ${[...failures.values()].reduce((sum, v) => sum + v.count, 0)} mismatches`,
  );
  assert.equal(checked, 720000);
  assert.deepEqual(Object.fromEntries(failures), {});
});

await test("逆回転のセッション柄3つと7の自動揃いは通常の停止出目とは別で、払出を増やさない", () => {
  const s = initial();
  s.verdict = { won: true, kind: "cz", clip: "session" };
  assert(start(s, "miss", () => 0.99));
  assert.equal(patterns(s.positions), "session");
  assert.equal(s.pay, 0);
  assert.equal(s.games, 0);
  for (const i of orders[0]) stop(s, i);
  assert.equal(patterns(s.positions), "miss");
  for (const [kind, labels] of [
    ["bonus", "red"],
    ["double", "diagonal+diagonal"],
    ["blue", "blue"],
  ] as const) {
    const first = initial();
    first.judge = { step: "ready", floor: "bonus", setting: 1 };
    assert(decideJudge(first, () => 0.99, kind));
    assert.equal(patterns(first.positions), labels);
    assert.equal(first.games, 0);
    assert.equal(first.totalOut, 0);
    assert.equal(first.coins, 500);
  }
});
