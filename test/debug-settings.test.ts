import assert from "node:assert/strict";
import test from "node:test";
import { borrow, initial, start, stop } from "../src/engine/game.ts";
import { activeCeiling } from "../src/engine/ceiling.ts";
import { commonBellShare, triggerRates } from "../src/engine/draw-role.ts";
import { decideJudge, openJudge } from "../src/engine/live-judge.ts";
import { pointDraw } from "../src/engine/gifts.ts";
import { blueRate, doubleRate } from "../src/engine/judge-right.ts";
import { chances } from "../src/engine/st-trigger.ts";
import { drawSection } from "../src/engine/session-run.ts";
import { prepareCZ } from "../src/engine/session-cz.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { playGame, snapshot } from "./support.ts";

const reload = (s: ReturnType<typeof initial>) =>
  readTransfer(writeTransfer(snapshot(s))).s;

await test("設定0は天井前の直撃・練習・スタンプ・通常CZでボーナスに当選しない", () => {
  for (const high of [false, true]) {
    for (const role of [
      "middleCherry",
      "strong",
      "cherry",
      "bell",
      "miss",
    ] as const) {
      const s = initial();
      Object.assign(s, { setting: 0, mode: "cz", high, left: 1, since: 200 });
      assert(start(s, role, () => 0));
      assert.equal(s.spin?.event, "");
      assert.equal(s.spin?.signal, undefined);
      for (const i of [0, 1, 2]) assert(stop(s, i));
      assert.equal(s.left, 0);
      playGame(s, "miss", 0.99);
      assert.equal(s.mode, "normal");
      assert.equal(s.at, 0);
    }
  }
  for (const result of ["auto", "now"] as const) {
    const s = initial();
    s.setting = 0;
    prepareCZ(s, { kind: "cz", game: 8, result });
    assert(start(s, "middleCherry", () => 0));
    assert.equal(s.spin?.event, result === "auto" ? "" : "pass");
  }
  const s = initial();
  s.setting = 0;
  s.since = 150;
  s.stamps = 11;
  // A low draw would win the direct, high-stage or stamp lottery in setting 1.
  for (const role of [
    "replay",
    "strong",
    "middleCherry",
    ...Array<"strong">(24).fill("strong"),
  ] as const) {
    borrow(s);
    playGame(s, role, 0);
    assert.equal(s.mode, "normal");
    assert.ok(!s.cue?.prize && !s.park?.cue?.prize);
    assert.equal(s.at, 0);
  }
  assert.equal(s.stamps, null);
  // Even a park visit with rare roles does not pre-award a session.
  const p = initial();
  p.setting = 0;
  for (let i = 0; i < 40; i++) {
    borrow(p);
    playGame(p, "", triggerRates.middleCherry + triggerRates.strong / 2);
    assert.equal(p.mode, "normal");
    assert.ok(!p.cue?.prize && !p.park?.cue?.prize);
  }
});

await test("設定0は設定1、設定7は設定6と同じ小役と共通ベルを抽選する", () => {
  function spin(setting: 0 | 1 | 6 | 7, roll: number) {
    const s = initial();
    s.setting = setting;
    s.ceiling = 850;
    assert(start(s, "", () => roll));
    return s.spin?.role;
  }
  for (const [debug, base] of [
    [0, 1],
    [7, 6],
  ] as const) {
    assert.equal(commonBellShare(debug), commonBellShare(base));
    for (let i = 0; i < 1000; i++)
      assert.equal(spin(debug, i / 1000), spin(base, i / 1000));
  }
});

await test("設定0は通常時とCZの天井でDUAL DRIVEを確定する", () => {
  for (const mode of ["normal", "cz"] as const) {
    let s = initial();
    s.setting = 0;
    s.mode = mode;
    s.left = mode === "cz" ? 3 : 0;
    s.ceiling = mode === "cz" ? 250 : 850;
    s.since = activeCeiling(s) - 1;
    // Normal play leads there over three games before the ceiling.
    if (mode === "normal") {
      s.since -= 3;
      for (let n = 0; n < 3; n++) playGame(s, "miss", 0.99);
      assert.equal(s.pledge?.award, "legend");
      assert.equal(s.since, activeCeiling(s) - 1);
    }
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
    assert(openJudge(s));
    assert.equal(s.judge?.step, "ready");
    s = reload(s);
    assert(decideJudge(s, () => assert.fail("DUAL DRIVE rerolled")));
    assert.equal(s.mode, "legend");
    assert.equal(s.left, 10);
    assert.equal(s.meters[0].legend, 1);
  }
});

await test("設定7は通常時・CZで100Gを通過し、復元後も通常の天井を使う", () => {
  for (const mode of ["normal", "cz"] as const) {
    for (const ceiling of [250, 850] as const) {
      let s = initial();
      s.setting = 7;
      s.mode = mode;
      s.ceiling = ceiling;
      s.left = mode === "cz" ? 8 : 0;
      s.since = 96;
      for (let i = 0; i < 4; i++) playGame(s, "miss", 0.99);
      assert.equal(s.at, 0);
      assert.equal(s.since, 100);
      s = reload(s);
      assert.equal(activeCeiling(s), ceiling);
      s.since = ceiling - (mode === "cz" ? 1 : 4);
      for (let i = s.since; i < ceiling; i++) playGame(s, "miss", 0.99);
      assert.equal(s.at, 1);
      assert.equal(s.meters[7].at, 1);
      assert.equal(s.mode, "bonus");
    }
  }
});

await test("設定7の通常・上位STの当選率は設定6と同じ", () => {
  for (const upper of [false, true]) {
    for (const phase of ["intro", "main", "st"] as const) {
      const s = { ...initial(), phase, upper };
      for (const role of [
        "replay",
        "cherry",
        "melon",
        "chance",
        "strong",
      ] as const) {
        assert.deepEqual(
          chances({ ...s, setting: 7 }, role),
          chances({ ...s, setting: 6 }, role),
        );
      }
    }
  }
});

await test("設定0は初当たり後の抽選に設定6と同じ当選率を使う", () => {
  assert.equal(doubleRate(0), doubleRate(6));
  for (const upper of [false, true]) {
    assert.equal(blueRate(0, upper), blueRate(6, upper));
    const zero = { ...initial(), setting: 0 as const, upper, points: 95 };
    const six = { ...zero, setting: 6 as const };
    for (const phase of ["intro", "main", "st"] as const) {
      assert.deepEqual(
        chances({ ...zero, phase }, "replay"),
        chances({ ...six, phase }, "replay"),
      );
    }
    assert.deepEqual(
      pointDraw(zero, "chance", () => 0.1),
      pointDraw(six, "chance", () => 0.1),
    );
  }
  const festival = (setting: 0 | 6) => {
    const s = initial();
    s.setting = setting;
    s.mode = "extra";
    s.left = 8;
    drawSection(s, "miss", () => 0.4);
    return s.run?.clear;
  };
  assert.equal(festival(0), festival(6));
});
