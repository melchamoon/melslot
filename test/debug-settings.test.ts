import assert from "node:assert/strict";
import test from "node:test";
import { initial, start, stop } from "../src/engine/game.ts";
import { activeCeiling } from "../src/engine/ceiling.ts";
import { drawRole, roleRates, triggerRates } from "../src/engine/draw-role.ts";
import { decideJudge } from "../src/engine/live-judge.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { playGame, snapshot } from "./support.ts";

const reload = (s: ReturnType<typeof initial>) =>
  readTransfer(writeTransfer(snapshot(s))).s;

await test("設定0は設定1と同じ小役を抽選し、通常時とCZの天井でDUAL DRIVEを確定する", () => {
  for (const mode of ["normal", "cz", "rush", "bonus", "legend"] as const) {
    for (let i = 0; i < 1000; i++)
      assert.equal(drawRole(mode, i / 1000, 0), drawRole(mode, i / 1000, 1));
  }
  for (const mode of ["normal", "cz"] as const) {
    let s = initial();
    s.setting = 0;
    s.mode = mode;
    s.left = mode === "cz" ? 3 : 0;
    s.since = activeCeiling(s) - 1;
    assert(start(s, "", () => 0.99));
    assert.equal(s.spin?.role, "miss");
    assert.equal(s.spin?.event, "legend");
    assert(stop(s, 0));
    s = reload(s);
    assert(stop(s, 1));
    assert(stop(s, 2));
    assert.equal(s.at, 1);
    assert.equal(s.verdict?.kind, "legend");
    assert.equal(s.judge?.drive, true);
    assert.equal(s.meters[0].at, 1);
    s = reload(s);
    playGame(s, "miss", 0.99);
    s = reload(s);
    playGame(s, "miss", 0.99);
    assert.equal(s.judge?.step, "ready");
    s = reload(s);
    assert(decideJudge(s, () => assert.fail("DUAL DRIVE rerolled")));
    assert.equal(s.mode, "legend");
    assert.equal(s.left, 7);
    assert.equal(s.meters[0].legend, 1);
  }
});

await test("設定7は通常時・CZで100G天井になり、小役確率が増える", () => {
  assert.equal(roleRates(7).cherry, triggerRates.cherry * 2);
  assert.equal(roleRates(7).replay, triggerRates.replay * 1.25);
  for (const mode of ["normal", "cz"] as const) {
    let s = initial();
    s.setting = 7;
    s.mode = mode;
    s.left = mode === "cz" ? 3 : 0;
    s.since = 98;
    assert.equal(activeCeiling(s), 100);
    playGame(s, "", 0.99);
    assert.equal(s.since, 99);
    s = reload(s);
    playGame(s, "", 0.99);
    assert.equal(s.at, 1);
    assert.equal(s.meters[7].at, 1);
    assert.equal(s.mode, "bonus");
    s.setting = 1;
    assert.equal(activeCeiling(s), 850);
  }
});
