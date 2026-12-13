import assert from "node:assert/strict";
import test from "node:test";
import { guideClock, guideDuration, guideTone } from "../src/guide-timing.ts";
import { reverseMoves } from "../src/reveal-timing.ts";

await test("着地は1秒・当たりは2秒。導光板だけ3秒で消え、リールは着地から全25周期点灯", (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const at: number[] = [];
  for (const [cue, tone, hit] of [
    ["chance", "silver", 1000],
    ["session", "cyan", 1000],
    ["bonus", "rainbow", 2000],
  ] as const) {
    assert.equal(guideTone[cue], tone);
    const plan = reverseMoves([1, 3, 5], cue);
    const landing = Math.max(...plan.map((r) => r.duration));
    const onset = Date.now();
    const mark = () => {
      at.push(Date.now() - onset);
    };
    at.length = 0;
    // Setting up the first plate took 37 ms. That is part of the 3 s.
    t.mock.timers.tick(37);
    guideClock(
      onset,
      landing,
      { flowers: mark, glassOff: mark, release: mark, play: mark },
      Date.now,
    );
    t.mock.timers.tick(hit - 38);
    assert.deepEqual(at, []);
    t.mock.timers.tick(1);
    assert.deepEqual(at, [hit]);
    t.mock.timers.tick(3000 - hit);
    assert.deepEqual(at, [hit, 3000]);
    t.mock.timers.tick(hit + 2500 - 3000);
    assert.deepEqual(at, [hit, 3000, hit + 2500]);
    t.mock.timers.tick(129);
    assert.equal(at.length, 3);
    t.mock.timers.tick(1);
    assert.deepEqual(at, [hit, 3000, hit + 2500, hit + 2630]);
  }
  assert.equal(guideDuration, 3000);
});
await test("逆回転中・花揃い後・消灯直前の非表示時間を除く。復帰処理の重複でも1回だけ本回転", (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const events: string[] = [];
  const clock = guideClock(
    Date.now(),
    1000,
    {
      flowers: () => events.push("花"),
      glassOff: () => events.push("消灯"),
      release: () => events.push("復帰"),
      play: () => events.push("本回転"),
    },
    Date.now,
  );
  for (const [gap, n] of [
    [999, 0],
    [1999, 1],
    [499, 2],
    [129, 3],
  ] as const) {
    t.mock.timers.tick(gap);
    const elapsed = clock.elapsed();
    clock.pause(true);
    t.mock.timers.tick(5000);
    clock.pause(true);
    assert.equal(clock.elapsed(), elapsed);
    assert.equal(events.length, n);
    clock.pause(false);
    clock.pause(false);
    t.mock.timers.tick(1);
    assert.equal(events.length, n + 1);
  }
  t.mock.timers.tick(10000);
  assert.deepEqual(events, ["花", "消灯", "復帰", "本回転"]);
});
await test("セーブの差替えで取消しても以前のタイマーから再始動しない", (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  for (const hidden of [false, true]) {
    const fail = () => assert.fail("stale guide");
    const clock = guideClock(
      Date.now(),
      2000,
      { flowers: fail, glassOff: fail, release: fail, play: fail },
      Date.now,
    );
    t.mock.timers.tick(1150);
    clock.pause(hidden);
    clock.cancel();
    clock.pause(false);
    t.mock.timers.tick(10000);
  }
});
