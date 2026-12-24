import assert from "node:assert/strict";
import test from "node:test";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import { openJudge } from "../src/engine/live-judge.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { driveFrame } from "../src/drive-frame.ts";
import {
  beforeSettlement,
  displayedScene,
  holdScene,
} from "../src/scene-view.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { finishDriveJudge, snapshot } from "./support.ts";

function lever(s: GameState, flag: Flag, r = 0.98) {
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
function load(s: GameState) {
  return readTransfer(writeTransfer(snapshot(s))).s;
}
/** Through the announcement, the JUDGE and the whole flight. */
function flown(ending: number) {
  const s = initial();
  for (const flag of ["legend", "miss"] as const) {
    lever(s, flag);
    assert.equal(land(s), undefined);
  }
  finishDriveJudge(s);
  while (s.left) {
    lever(s, "miss");
    assert.equal(driveFrame(s), undefined);
    assert.equal(land(s), undefined);
  }
  lever(s, "miss", ending);
  assert.equal(land(s), undefined);
  return s;
}

await test("飛行の終了画面は、復活するときもしないときも同じ場面のまま次のレバーまで残る", () => {
  const over = flown(0.98);
  const back = flown(0.01);
  assert.equal(over.mode, "bonus");
  assert.equal(back.mode, "legend");
  assert.equal(back.left, 3);
  for (const s of [over, back])
    for (const t of [s, load(s)]) {
      const scene = displayedScene(t);
      assert.equal(t.scene, undefined);
      assert.deepEqual(
        [scene.mode, scene.left, scene.message],
        ["legend", 0, ""],
      );
      assert(maxBet(t));
      assert.equal(displayedScene(t).mode, "legend");
    }
});

await test("DUAL BONUSの払い出しでは、レア役の上乗せだけを合計の下に出す", () => {
  const s = flown(0.98);
  const total = s.legend!.total;
  assert(total >= 500);
  lever(s, "strong", 0.85);
  assert.equal(s.legend!.climb, undefined);
  assert.deepEqual(driveFrame(s), { total, gain: 0 });
  assert.deepEqual(land(s), { total: total + 300, gain: 300 });
  assert.equal(s.left, total + 300); // The rare role adds without consuming.
  assert.deepEqual(driveFrame(load(s)), { total: total + 300, gain: 300 });
  lever(s, "bell", 0.12);
  assert.deepEqual(land(s), { total: total + 300, gain: 0 });
  assert.equal(s.left, total + 285);
});

await test("DUAL BONUSの終了と再演で、前の上乗せは残らない", () => {
  const s = flown(0.98);
  s.left = 15;
  lever(s, "bell", 0);
  land(s);
  assert(s.bonusResult && s.verdict);
  assert.equal(driveFrame(displayedScene(s))?.gain, 0);
  lever(s, "miss");
  assert.equal(driveFrame(s), undefined);
  assert.equal(land(s), undefined);
  delete s.scene;
  assert(openJudge(s));
  assert.equal(driveFrame(s), undefined);
  assert.equal(s.legend?.total, 0);
  assert.equal(s.left, 10);
});
