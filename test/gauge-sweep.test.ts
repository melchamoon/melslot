import test from "node:test";
import assert from "node:assert/strict";
import { planSweep, sweepAt } from "../src/gauge/sweep.ts";

await test("ゲージは一度も止まらず戻らずに、加算分だけ進む", () => {
  for (const [points, gain] of [
    [20, 10],
    [95, 5],
    [50, 100],
    [150, 50],
    [90, 300],
    [0, 1000],
  ]) {
    const run = planSweep(points, gain);
    const from = points % 100;
    let last = from;
    for (let age = 16; age < run.span; age += 16) {
      const { value, turns, running } = sweepAt(run, age);
      const total = turns * 100 + value;
      assert(running);
      assert(value >= 0 && value <= 100);
      assert(total > last, `${points}+${gain} stands still at ${age}ms`);
      last = total;
    }
    assert(last <= from + gain);
    assert.deepEqual(sweepAt(run, run.span), {
      value: (points + gain) % 100,
      turns: Math.floor((from + gain) / 100),
      running: false,
    });
  }
});

await test("満タンを通るたびに1周と数え、ちょうど100の倍数なら最後の周で終わる", () => {
  const run = planSweep(150, 300);
  assert.equal(run.turns.length, 3);
  for (const [i, at] of run.turns.entries()) {
    assert.equal(sweepAt(run, at - 2).turns, i);
    assert(sweepAt(run, at - 2).value > 95);
    assert.equal(sweepAt(run, at).turns, i + 1);
    assert(sweepAt(run, at).value < 5);
  }
  assert(run.turns[2] < run.span);
  const flush = planSweep(50, 50);
  assert.deepEqual(flush.turns, [flush.span]);
  assert.deepEqual(planSweep(20, 10).turns, []);
});

await test("加算が大きくても短く収め、到着前は動かさない", () => {
  const spans = [5, 30, 100, 300, 1000].map((gain) => planSweep(1, gain).span);
  assert.deepEqual(
    spans.toSorted((a, b) => a - b),
    spans,
  );
  assert(spans[0] > 250 && spans[4] < 1200);
  assert.deepEqual(sweepAt(planSweep(250, 100), 0), {
    value: 50,
    turns: 0,
    running: false,
  });
});
