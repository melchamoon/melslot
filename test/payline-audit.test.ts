import assert from "node:assert/strict";
import { test } from "node:test";
import { initial, start, stop } from "../src/engine/game.ts";
import { decideJudge } from "../src/engine/live-judge.ts";
import { period, strips } from "../src/engine/reels.ts";
import type { GameState, Role } from "../src/engine/types.ts";
import { progress } from "../src/skills/progress.ts";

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
  spill: 1,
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
const draws: readonly Draw[] = [
  "bell",
  "common",
  "replay",
  "cherry",
  "middleCherry",
  "chance",
  "strong",
  "melon",
  "miss",
];
// The eight answers of a bell. None starts on the left.
const answers = orders
  .slice(2)
  .flatMap((order) =>
    (["red", "blue"] as const).map((seven) => ({ order, seven })),
  );
type Answer = (typeof answers)[number];
// The half turn that starts at a red seven aims at it, the rest at the blue.
const redFrom = [0, 3, 5];
const aimed = (reel: number, from: number) =>
  (from - redFrom[reel] + size) % size < 10 ? "red" : "blue";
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
    else if (x === 1 && y === 1 && z === 1)
      seen.push(n === 1 ? "bell" : n === 3 ? "common" : "spill");
    else if (n === 1 && y === 1 && Math.min(x, z) === 1 && Math.max(x, z) === 6)
      seen.push("spill");
    else if (
      x === 4 &&
      y === 4 &&
      n === 3 &&
      (z === 4 || (z === 0 && centers[2] === 7))
    )
      seen.push("melon");
    else if (x === 6 && y === 6 && z === 6 && n === 1) seen.push("replay");
    else if (x === 6 && y === 6 && z === 6 && n === 4)
      seen.push("middleCherry");
    else if (x === 6 && y === 6 && z === 7 && n === 1) seen.push("chance");
    else if (x === 6 && y === 6 && z === 7) seen.push("strong");
    else if (x === 7 && y === 7 && z === 7 && n === 1) seen.push("session");
    else if (x === 0 && y === 0 && z === 0 && n === 1) seen.push("red");
    else if (x === 0 && y === 0 && z === 0 && n >= 3) seen.push("diagonal");
    else if (x === 3 && y === 3 && z === 3 && n === 1) seen.push("blue");
    // An extra straight line looks like a win even where it is unpaid.
    else if (x === y && y === z)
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
  answer: Answer | undefined,
  from: number[],
): Paid {
  if (flag === "bell") {
    assert(answer);
    const right =
      order.join() === answer.order.join() &&
      aimed(order[0], from[order[0]]) === answer.seven;
    return right ? "bell" : "spill";
  }
  if (flag === "cherry" && !reachable(0, from[0], 0, 5)) return "miss";
  if (flag === "melon" && !from.every((p, i) => reachable(i, p, i - 1, 4)))
    return "miss";
  return flag;
}

await test("旧出目の重複とスイカこぼし時の見かけの揃いを配列だけで識別できる", () => {
  assert.deepEqual(
    strips.map((s) => s.length),
    [20, 20, 20],
  );
  assert.equal(patterns([16, 11, 3]), "strong");
  assert.equal(patterns([10, 9, 11]), "spill");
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

await test("全役と8通りの押し順ベルを6押し順×各20コマで精算し、停止図柄・配当・再遊技を独立に照合", (t) => {
  const failures = new Map<string, { count: number; example: unknown }>();
  let checked = 0,
    badPayments = 0;
  function scan(flag: Draw, index?: number) {
    const answer = index === undefined ? undefined : answers[index];
    const roll = index === undefined ? 0.9 : (index + 0.5) / answers.length;
    const rng = () => roll;
    let paid = 0,
      missed = 0;
    for (const order of orders)
      for (const from of phases) {
        const s = initial();
        // Half of the bells show their order. The reels do not know that.
        const guided = !!answer && from[2] % 2 === 0;
        if (guided) {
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
          spin.answer?.order.join() !== answer?.order.join() ||
          spin.answer?.seven !== answer?.seven ||
          !!spin.nav !== guided
        ) {
          assert.fail(`Wrong test setup: ${flag}/${index}`);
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
        const target = expected(flag, order, answer, from);
        // The BARs join in once the cherry is there.
        if (
          flag === "middleCherry" &&
          order[0] === 0 &&
          reachable(0, from[0], 0, 2)
        ) {
          for (const i of [1, 2])
            if (reachable(i, from[i], i - 1, 5))
              assert.equal(
                strips[i][(s.positions[i] + i - 1 + size) % size],
                5,
              );
        }
        const shown = visible[key(s.positions)];
        const coins = pay[target];
        if (target === "miss" || target === "spill") missed++;
        else paid++;
        const wrongAward =
          s.pay !== coins ||
          s.totalOut !== coins ||
          s.coins !== before - 3 + coins ||
          s.replay !== (target === "replay");
        if (wrongAward) badPayments++;
        if (
          shown !== target ||
          s.lastRole !==
            (target === "common"
              ? "bell"
              : target === "spill"
                ? "miss"
                : target) ||
          wrongAward ||
          s.games !== 1
        ) {
          const issue = `${flag} expected ${target}, saw ${shown} / ${s.lastRole} / ${s.pay}`;
          const first = failures.get(issue) ?? {
            count: 0,
            example: { order, answer, from, positions: s.positions },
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
      answer
    )
      t.diagnostic(
        `${flag} ${answer ? answer.order.join("") + answer.seven : ""} expected ${paid}, missed ${missed}`,
      );
  }
  for (const flag of draws) if (flag !== "bell") scan(flag);
  for (const i of answers.keys()) scan("bell", i);
  t.diagnostic(
    `${checked} spins, ${badPayments} incorrect payouts/replays, ${[...failures.values()].reduce((sum, v) => sum + v.count, 0)} mismatches`,
  );
  assert.equal(checked, 768000);
  assert.deepEqual(Object.fromEntries(failures), {});
});

await test("目押し補助は全押し順・全20コマで近くの図柄を優先し、ナビの順番と配当を守る", () => {
  function scan(flag: Draw, index?: number) {
    const s = initial();
    s.games = 400;
    const p = progress(s);
    p.levels = { waitCut: 1, autoAim: 1, aimMaster: 1 };
    const answer = index === undefined ? undefined : answers[index];
    if (answer) {
      s.mode = "bonus";
      s.bonusType = "opening";
      s.left = 100;
    }
    assert(
      start(s, flag, () =>
        index === undefined ? 0.98 : (index + 0.5) / answers.length,
      ),
    );
    if (answer) assert.deepEqual(s.spin?.answer, answer);
    for (const order of orders) {
      const target =
        answer && order.join() !== answer.order.join() ? "spill" : flag;
      function check(state: GameState, n: number) {
        const i = order[n];
        // Equal stopped windows have identical remaining choices. Exercise
        // all 20 timings, then branch once for each distinct window.
        const visited = new Set<number>();
        for (let from = 0; from < size; from++) {
          const next = structuredClone(state);
          const steps = (n + 1) * size + state.positions[i] - from;
          assert(stop(next, i, ((steps - 0.5) * period) / size));
          const pos = next.positions[i];
          if ((from - pos + size) % size > 4) {
            if (flag === "melon") assert(!reachable(i, from, i - 1, 4));
            else {
              assert.equal(i, 0);
              assert(flag === "cherry" || flag === "middleCherry");
              assert(!reachable(i, from, 0, flag === "cherry" ? 5 : 2));
            }
          }
          if (next.spin) {
            if (!visited.has(pos)) check(next, n + 1);
            visited.add(pos);
          } else {
            assert.equal(visible[key(next.positions)], target);
            assert.equal(next.pay, pay[target]);
            if (flag === "middleCherry") assert.equal(next.centers[0], 2);
          }
        }
      }
      check(s, 0);
    }
  }
  for (const flag of draws) if (flag !== "bell") scan(flag);
  for (const index of answers.keys()) scan("bell", index);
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
