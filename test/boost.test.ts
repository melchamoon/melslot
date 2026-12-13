import assert from "node:assert/strict";
import test from "node:test";
import { debugPreferences } from "../src/debug/preferences.ts";
import { startDebug } from "../src/debug/draw.ts";
import { describe } from "../src/debug/draw-plans.ts";
import { boostPhase, type BoostPhase } from "../src/engine/boost.ts";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { lockCabinet } from "../src/release.ts";
import {
  beforeSettlement,
  displayedScene,
  holdScene,
} from "../src/scene-view.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { snapshot, malformed } from "./support.ts";

const reload = (s: GameState) => readTransfer(writeTransfer(snapshot(s))).s;
function finish(s: GameState) {
  for (const i of [1, 2, 0])
    if (!s.spin?.stopped.includes(i)) assert(stop(s, i));
}
function game(s: GameState, flag: Flag, r = 0.99) {
  assert(start(s, flag, () => r));
  const phase = boostPhase(s);
  finish(s);
  return phase;
}
function next(s: GameState, phase: BoostPhase) {
  assert(start(s, "miss", () => 0.99));
  assert.equal(boostPhase(s), phase);
  assert(stop(s, 1));
  assert(!start(s, "boost"));
  const copy = reload(s);
  assert.equal(boostPhase(copy), phase);
  finish(copy);
  assert.equal(boostPhase(copy), phase);
  assert(maxBet(copy));
  assert.equal(boostPhase(copy), phase);
  return reload(copy);
}

await test("51・151・301・501・701Gは当該レバーから2Gの会話。旧5地点では抽選しない", () => {
  for (const setting of [1, 2, 3, 4, 5, 6] as const) {
    const rates = [
      0.5,
      [0.5, 0.5, 0.5, 0.547, 0.586, 0.625][setting - 1],
      1,
      0.5,
      0.25,
    ];
    for (const [i, g] of [51, 151, 301, 501, 701].entries()) {
      const rate = rates[i];
      for (const r of [rate - 0.00001, ...(rate === 1 ? [] : [rate])]) {
        let s = { ...initial(), setting, since: g - 1 };
        assert.equal(game(s, "miss", r), "first");
        assert.equal(s.since, g);
        assert.equal(s.boost > 0, r < rate);
        const left = s.boost;
        s = next(s, "second");
        assert.equal(s.boost, left);
        s = next(s, left ? "stage" : "miss");
        assert.equal(s.boost, Math.max(0, left - 1));
        if (!left) next(s, "");
      }
    }
    for (const g of [50, 150, 300, 450, 650]) {
      const s = { ...initial(), setting, since: g - 1 };
      assert.equal(game(s, "miss", 0.001), "");
      assert.equal(s.boost, 0);
    }
  }
});

await test("楽屋は指定の16〜32Gを全消化。途中復元、最終G停止とBETで画を変えない", () => {
  for (const [r, length] of [
    [0.01, 16],
    [0.25, 20],
    [0.6, 24],
    [0.8, 28],
    [0.92, 32],
  ]) {
    let s = initial();
    s.since = 300;
    assert.equal(game(s, "miss", r), "first");
    assert.equal(s.boost, length);
    s = next(s, "second");
    for (let remaining = length; remaining; remaining--) {
      assert.equal(s.boost, remaining);
      s = next(s, "stage");
    }
    assert.equal(s.boost, 0);
    assert.equal(boostPhase(s), "stage");
    next(s, "");
  }
});

await test("抽選は煽りの初回・2G目から有効。強セッション目は即練習、直撃優先で残留なし", () => {
  for (const role of ["melon", "cherry", "chance", "strong"] as const) {
    for (const first of [true, false]) {
      const s = initial();
      if (!first) {
        s.since = 300;
        assert.equal(game(s, "miss"), "first");
      }
      assert(start(s, role, () => 0.12));
      assert.equal(boostPhase(s), first ? "first" : "second");
      assert.equal(s.spin?.cue?.prize, "cz");
      const before = beforeSettlement(s);
      finish(s);
      holdScene(s, before);
      assert.equal(s.boost, 0);
      assert.equal(
        boostPhase(displayedScene(reload(s))),
        first ? "first" : "second",
      );
      delete s.scene;
      assert.equal(game(s, "miss"), "");
      assert.equal(s.cue?.left, 7);
    }
  }
  const s = initial();
  s.since = 300;
  assert.equal(game(s, "middleCherry"), "");
  assert.equal(s.boost, 0);
  assert.equal(s.mode, "bonus");
});

await test("見送りの会話で昇格なし。規定Gと役の重複も1組で余計な乱数を使わない", () => {
  for (const role of ["cherry", "melon", "chance"] as const) {
    const s = initial();
    assert.equal(game(s, role), "first");
    assert.equal(s.boost, 0);
    assert.equal(game(s, "miss"), "second");
    assert.equal(game(s, "miss"), "miss");
    assert.equal(s.cue, null);
  }
  const s = initial();
  s.since = 50;
  const trials = [0.9, 0.2, 0.9, 0.9];
  assert(
    start(s, "cherry", () => {
      assert(trials.length);
      return trials.shift()!;
    }),
  );
  assert.deepEqual(trials, []);
  assert.equal(boostPhase(s), "first");
  finish(s);
  assert.equal(s.boost, 28);
  assert.equal(game(s, "miss"), "second");
  assert.equal(game(s, "miss"), "stage");
});

await test("デバッグの標準・指定・見送りを最初のレバーから再現。旧キューは残りGを維持", () => {
  const legacy = debugPreferences({
    debug: { force: "boost", details: { boost: "17" } },
  });
  assert.deepEqual(legacy.details, { boost: "17", boostPhase: "first" });
  for (const phase of ["", "first", "second", "stage", "miss"]) {
    const details = phase
      ? describe("boost", { boostPhase: phase, boost: "1" }).data
      : undefined;
    const s = initial();
    assert(
      startDebug(s, debugPreferences({ debug: { force: "boost", details } })),
    );
    const expected = phase === "miss" || !phase ? "first" : phase;
    assert.equal(boostPhase(s), expected);
    const active = reload(s);
    finish(active);
    assert.equal(boostPhase(active), expected);
    assert.equal(
      active.boost,
      !phase ? 32 : phase === "stage" || phase === "miss" ? 0 : 1,
    );
    if (expected === "first") assert.equal(game(active, "miss"), "second");
    assert.equal(
      game(active, "miss"),
      phase === "stage" ? "" : phase === "miss" ? "miss" : "stage",
    );
    lockCabinet(s);
    assert.equal(s.boost, 0);
    assert.equal(boostPhase(s), "");
    assert(s.bet);
  }
});

await test("旧データの残りGと秘匿を維持し、不正な表示段階を拒否", () => {
  const s = initial();
  const old = { ...s, boost: 11 };
  Reflect.deleteProperty(old, "boostView");
  const visible = readTransfer(malformed({ s: old })).s;
  assert.equal(boostPhase(visible), "stage");
  assert.equal(next(visible, "stage").boost, 10);
  const secret = readTransfer(malformed({ s: { ...old, secret: true } })).s;
  assert.equal(boostPhase(secret), "");
  assert.equal(next(secret, "").boost, 10);
  assert.throws(() =>
    readTransfer(malformed({ s: { ...s, boostView: "unknown" } })),
  );
  assert(start(s, "boost"));
  assert.throws(() =>
    readTransfer(malformed({ s: { ...s, spin: { ...s.spin, boostView: 1 } } })),
  );
});
