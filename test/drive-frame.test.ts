import assert from "node:assert/strict";
import test from "node:test";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import {
  driveFrame,
  driveStep,
  driveAction,
  driveSize,
} from "../src/drive-frame.ts";
import {
  beforeSettlement,
  displayedScene,
  holdScene,
} from "../src/scene-view.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { snapshot } from "./support.ts";

function lever(s: GameState, flag: Flag, r: number) {
  assert(start(s, flag, () => r));
  delete s.scene;
}
function land(s: GameState) {
  const [a, b, c] = s.spin!.nav ?? [2, 0, 1];
  assert(stop(s, a));
  assert(stop(s, b));
  const before = beforeSettlement(s);
  assert(stop(s, c));
  holdScene(s, before);
  return driveFrame(displayedScene(s));
}
function entry() {
  const s = initial();
  lever(s, "legend", 0);
  assert.equal(land(s), undefined);
  lever(s, "miss", 0);
  assert.equal(land(s), undefined);
  assert.equal(s.legend!.total, 0);
  const announced = driveStep(s);
  lever(s, "miss", 0);
  assert.equal(driveAction(announced, driveStep(s)), "lever");
  assert.equal(driveAction(announced, driveStep(load(s))), undefined);
  assert.equal(land(s)?.gain, 50);
  assert.equal(s.legend!.total, 50);
  return s;
}
function load(s: GameState) {
  return readTransfer(writeTransfer(snapshot(s))).s;
}

await test("DUAL DRIVEは同じ役と停止なら第2停止まで候補額が異なっても全く同じ画になる", () => {
  for (const [a, b] of [
    [0, 2],
    [1, 2],
    [2, 1],
    [1, 0],
    [2, 0],
    [0, 1],
  ]) {
    const s = entry(),
      t = entry();
    lever(s, "miss", 0);
    lever(t, "miss", 0.999);
    assert.notEqual(s.spin!.value, t.spin!.value);
    for (const at of [-1, a, b]) {
      if (at !== -1) {
        assert(stop(s, at));
        assert(stop(t, at));
        assert.equal(driveFrame(s)!.lane, at);
      }
      assert.deepEqual(driveFrame(s), driveFrame(t));
      assert.equal(driveFrame(t)!.flare, false);
      assert.equal(driveFrame(t)!.gain, 0);
    }
    assert(stop(t, 3 - a - b));
    assert.equal(driveFrame(t)!.tier, "crown");
  }
});

await test("加算額が色と演出の長さを決め、延長は枚数の大小でなく実際に同じランプを保ったときに限る", () => {
  for (const [random, gain, tier] of [
    [0, 50, "beat"],
    [0.4, 100, "accent"],
    [0.66, 150, "accent"],
    [0.8, 200, "red"],
    [0.888, 300, "red"],
    [0.966, 500, "gold"],
    [0.996, 1000, "crown"],
  ] as const) {
    const s = entry();
    lever(s, "miss", random);
    const result = land(s)!;
    assert.equal(result.tier, tier);
    assert.equal(result.gain, gain);
    assert.equal(result.total, 50 + gain);
    assert.equal(result.flare, gain >= 300);
    assert.equal(result.lamps, 2);
    assert(!result.extended);
    lever(s, "strong", random);
    const extended = land(s)!;
    assert(extended.extended);
    assert.equal(extended.lamps, 2);
    assert.equal(extended.gain, Math.max(gain, 300));
  }
});

await test("最後の加算で7灯、MAX BETで合計を表示。再描画と転送後も同額で、レバーから目標枚数を表示", () => {
  const s = entry();
  for (let i = 0; i < 5; i++) {
    lever(s, "miss", 0);
    land(s);
  }
  lever(s, "miss", 0.999);
  const rolling = driveStep(s);
  const closed = land(s)!;
  assert.equal(closed.phase, "drive");
  assert.equal(closed.lamps, 7);
  assert.equal(closed.gain, 1000);
  assert.equal(closed.total, 1300);
  assert.equal(s.mode, "bonus");
  const settled = driveStep(displayedScene(s));
  assert.equal(driveAction(rolling, settled), "hit");
  assert(maxBet(s));
  const result = driveFrame(displayedScene(s))!;
  assert.equal(result.phase, "finish");
  assert.equal(result.total, closed.total);
  assert.equal(driveAction(settled, driveStep(displayedScene(s))), undefined);
  const t = load(s);
  assert.deepEqual(driveFrame(displayedScene(t)), result);
  assert.equal(driveAction(rolling, driveStep(displayedScene(t))), undefined);
  lever(t, "strong", 0.85);
  assert.equal(driveFrame(t)!.phase, "payout");
  assert.equal(driveFrame(t)!.gain, 0);
  const extra = land(t)!;
  assert.equal(extra.total, 1600);
  assert.equal(extra.gain, 300);
  assert(!extra.extended);
  assert.equal(t.left, 1599); // 1 nominal medal is distinct from the addition.
  lever(t, "bell", 0.12);
  assert.equal(land(t)!.gain, 0);
  assert.equal(t.left, 1584);
  assert.equal(driveFrame(t)!.total, 1600);
});
await test("交換されたデータやメニューで停止をやり直さず、復帰後に新たに止めたときだけ反応する", () => {
  const s = entry();
  const previous = driveStep(s);
  lever(s, "cherry", 0.92);
  const a = driveStep(s);
  assert.equal(driveAction(previous, a), "lever");
  assert(stop(s, 2));
  const b = driveStep(s);
  assert.equal(driveAction(a, b), "stop");
  assert.equal(driveAction(b, driveStep(s)), undefined);
  const t = load(s);
  const c = driveStep(t);
  assert.equal(driveAction(b, c), undefined);
  assert(stop(t, 1));
  const d = driveStep(t);
  assert.equal(driveAction(c, d), "stop");
  assert(stop(t, 0));
  assert.equal(driveAction(d, driveStep(t)), "hit");
  assert.equal(driveAction(d, driveStep(load(t))), undefined);
});

await test("押し順ミスでも上乗せと実払出は別。ボーナスの終了と再演で前の上乗せは残らない", () => {
  const s = entry();
  lever(s, "bell", 0.999);
  const [a, b, c] = s.spin!.nav!;
  for (const n of [b, a, c]) assert(stop(s, n));
  assert.equal(s.pay, 0);
  assert.equal(driveFrame(s)!.gain, 1000);
  for (let i = 0; i < 5; i++) {
    lever(s, "miss", 0);
    land(s);
  }
  s.left = 15;
  lever(s, "bell", 0);
  land(s);
  assert(s.bonusResult && s.verdict);
  assert.equal(driveFrame(displayedScene(s))?.gain, 0);
  lever(s, "miss", 0);
  assert.equal(driveFrame(s), undefined);
  assert.equal(land(s), undefined);
  lever(s, "miss", 0);
  assert.equal(driveFrame(s)!.total, 0);
  assert.equal(driveFrame(s)!.lamps, 0);
  assert.equal(land(s)!.gain, 50);
});

await test("合計の桁がさらに増えた場合も整数を省略せず幅だけを調整する", () => {
  assert.equal(driveSize("500", 50, 17), "17.00cqw");
  for (const text of [
    "9,990",
    "42,000",
    Number.MAX_SAFE_INTEGER.toLocaleString("ja-JP"),
  ]) {
    assert(parseFloat(driveSize(text, 50, 17)) < 17);
    assert(parseFloat(driveSize(text, 14.6, 4.1)) > 0);
  }
});
