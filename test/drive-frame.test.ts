import assert from "node:assert/strict";
import { decideJudge } from "../src/engine/live-judge.ts";
import test from "node:test";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { driveFrame } from "../src/drive-frame.ts";
import {
  beforeSettlement,
  displayedScene,
  holdScene,
} from "../src/scene-view.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { finishDriveJudge, malformed, snapshot } from "./support.ts";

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
  finishDriveJudge(s);
  lever(s, "miss", 0);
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
      }
      assert.deepEqual(driveFrame(s), driveFrame(t));
      assert.equal(driveFrame(t)!.gain, 0);
    }
    assert(stop(t, 3 - a - b));
    assert.equal(driveFrame(t)!.gain, 150);
  }
});

await test("ハズレとレア役のどちらも上乗せして残りゲームを1G消化する", () => {
  const s = entry();
  lever(s, "miss", 0.999);
  assert.deepEqual(land(s), {
    phase: "drive",
    total: 200,
    gain: 150,
  });
  assert.equal(s.left, 5);
  lever(s, "strong", 0);
  assert.deepEqual(land(s), {
    phase: "drive",
    total: 500,
    gain: 300,
  });
  assert.equal(s.left, 4);
});

await test("旧セーブの延長表示を外して、保存済みの合計と残りゲーム数から再開する", () => {
  const s = entry();
  lever(s, "strong", 0);
  land(s);
  Object.assign(s.legend!, { plus: true });
  s.left++;
  s.message = "延長！　＋300枚！";
  const resumed = load(s);
  assert.equal(resumed.message, "＋300枚！");
  assert.equal(resumed.left, 6);
  assert.equal(resumed.legend?.total, 350);
  lever(resumed, "strong", 0);
  land(resumed);
  assert.equal(resumed.left, 5);
  assert.equal(resumed.legend?.total, 650);
});

await test("最終ゲーム後のMAX BETで合計を表示。転送後も同額で、レバーからDUAL BONUSへ進む", () => {
  const s = entry();
  for (let i = 0; i < 5; i++) {
    lever(s, "miss", 0);
    land(s);
  }
  lever(s, "strong", 0.999);
  const closed = land(s)!;
  assert.equal(closed.phase, "drive");
  assert.equal(closed.gain, 1000);
  assert.equal(closed.total, 1300);
  assert.equal(s.mode, "bonus");
  const legacy = readTransfer(
    malformed({ ...snapshot(s), s: { ...s, driveResultPending: undefined } }),
  ).s;
  assert(maxBet(legacy));
  const withoutScene = load({ ...s, scene: undefined });
  assert(maxBet(withoutScene));
  assert(maxBet(s));
  const result = driveFrame(displayedScene(s))!;
  assert.equal(result.phase, "finish");
  assert.equal(result.total, closed.total);
  assert.deepEqual(driveFrame(displayedScene(legacy)), result);
  assert.deepEqual(driveFrame(displayedScene(withoutScene)), result);
  const t = load(s);
  assert.deepEqual(driveFrame(displayedScene(t)), result);
  lever(t, "strong", 0.85);
  assert.equal(t.driveResultPending, false);
  assert.equal(driveFrame(t)!.phase, "payout");
  assert.equal(driveFrame(t)!.gain, 0);
  const extra = land(t)!;
  assert.equal(extra.total, 1600);
  assert.equal(extra.gain, 300);
  assert.equal(t.left, 1599); // 1 nominal medal is distinct from the addition.
  lever(t, "bell", 0.12);
  assert.equal(land(t)!.gain, 0);
  assert.equal(t.left, 1584);
  assert.equal(driveFrame(t)!.total, 1600);
});
await test("押し順ミスでも上乗せと実払出は別。ボーナスの終了と再演で前の上乗せは残らない", () => {
  const s = entry();
  lever(s, "bell", 0.999);
  const old = structuredClone(s);
  old.spin!.value = 1000;
  assert.equal(load(old).spin?.value, 1000);
  const [a, b, c] = s.spin!.nav!;
  for (const n of [b, a, c]) assert(stop(s, n));
  assert.equal(s.pay, 0);
  assert.equal(driveFrame(s)!.gain, 150);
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
  assert.equal(land(s), undefined);
  assert(decideJudge(s));
  lever(s, "miss", 0);
  assert.equal(driveFrame(s)!.total, 0);
  assert.equal(land(s)!.gain, 50);
});
