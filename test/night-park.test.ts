import { test } from "node:test";
import assert from "node:assert/strict";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { parkDisplay, parkGates } from "../src/engine/park.ts";
import { boostPhase } from "../src/engine/boost.ts";
import { startDebug } from "../src/debug/draw.ts";
import { resetForScene } from "../src/debug/scenes.ts";
import { isDailyPlace } from "../src/daily-stage.ts";
import { screenPlace } from "../src/story.ts";
import { describe } from "../src/debug/draw-plans.ts";
import { debugPreferences } from "../src/debug/preferences.ts";
import {
  beforeSettlement,
  displayedScene,
  holdScene,
} from "../src/scene-view.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { snapshot, malformed } from "./support.ts";

const reload = (s: GameState) => readTransfer(writeTransfer(snapshot(s))).s;
function finish(s: GameState) {
  for (const reel of [0, 1, 2])
    if (!s.spin?.stopped.includes(reel)) assert(stop(s, reel));
}
function spin(s: GameState, flag: Flag | "" = "miss", value = 0.98) {
  assert(start(s, flag, () => value));
  finish(s);
}
function preview(s: GameState, data: Record<string, string>) {
  const { data: details } = describe("park", data);
  const prefs = debugPreferences({ debug: { force: "park", details } });
  assert.deepEqual(prefs.details, details);
  assert(startDebug(s, prefs, () => 0.98));
  assert.equal(prefs.force, "");
  assert(!prefs.inFlight);
  return s;
}

// The first game opens in the park only after a live.
const afterLive = (): GameState => ({ ...initial(), liveEnded: true });

await test("1・101・251・401・601Gで入園。旧規定Gは通常、特訓場より公園・練習と天井は優先", () => {
  for (const gate of parkGates) {
    const s = afterLive();
    if (gate !== 1) {
      s.since = gate - 2;
      spin(s, "miss", 0.02);
      assert(!s.cue && !s.park);
      s.boost = 8;
      s.boostView = "stage";
    }
    assert(start(s, "", () => 0.98));
    assert.equal(s.spin?.park?.gate, gate);
    assert.equal(parkDisplay(s)?.turn, 1);
    assert.equal(boostPhase(s), "");
    finish(s);
    assert.equal(s.boost, 0);
    assert.equal(s.since, gate);
    assert.equal(s.park?.left, 31);
    const practicing = initial();
    spin(practicing, "practice8");
    practicing.since = gate - 1;
    spin(practicing, "", 0.98);
    assert.equal(practicing.cue?.left, 7);
    assert.equal(practicing.park, null);
  }
  for (const r of [0.001, 0.01, 0.02, 0.04, 0.16, 0.21, 0.98]) {
    const s = initial();
    spin(s, "", r);
    assert.equal(s.park?.gate, 1);
    assert(!s.boost && !s.cue);
  }
  for (const flag of ["middleCherry", "judge", "at", "legend"] as const) {
    const s = initial();
    spin(s, flag);
    assert.equal(s.park, null);
    if (flag === "middleCherry") assert.equal(s.parody?.route, "normal");
    else assert.notEqual(s.mode, "normal");
  }
  const s = initial();
  s.since = 246;
  s.ceiling = 250;
  spin(s, "");
  assert(s.pledge?.omen);
  for (let n = 0; n < 3; n++) {
    assert.equal(s.mode, "normal");
    spin(s, "");
  }
  assert.equal(s.mode, "bonus");
  assert.equal(s.park, null);
});

await test("16〜32Gの全長で行き先は入口だけ。停止・再開・最終BETで会話も行き先も漏れない", () => {
  for (const [rate, total] of [
    [0.18, 16],
    [0.25, 20],
    [0.6, 24],
    [0.8, 28],
    [0.92, 32],
  ]) {
    let s = afterLive();
    let plan;
    let prior = 0;
    let previous = -1;
    for (let turn = 1; turn <= total; turn++) {
      assert(
        start(s, turn === 1 ? "" : "miss", () => (turn === 1 ? rate : 0.98)),
      );
      const p = parkDisplay(s);
      assert(p);
      assert.deepEqual(Object.keys(p).sort(), [
        "line",
        "quiet",
        "tone",
        "turn",
      ]);
      assert.equal(p.turn, turn);
      assert.equal(s.spin?.cue, undefined);
      if (turn === 1) plan = structuredClone(s.spin?.park?.cue);
      assert.deepEqual(s.spin?.park?.cue, plan);
      assert.equal(s.spin?.park?.left, total + 1 - turn);
      assert.equal(s.cue, null);
      if (turn === 1 || turn >= total - 1) assert(!p.quiet);
      if (!p.quiet) {
        if (prior && turn < total - 1) assert([2, 3].includes(turn - prior));
        assert.notEqual(p.line, previous);
        prior = turn;
        previous = p.line;
      }
      const before = beforeSettlement(s);
      for (const i of [1, 0]) {
        assert(stop(s, i));
        assert(!stop(s, i));
        assert(
          !start(s, "strong", () => {
            throw Error("re-roll");
          }),
        );
        s = reload(s);
        assert.deepEqual(parkDisplay(s), p);
      }
      finish(s);
      holdScene(s, before);
      if (!s.replay) assert(maxBet(s));
      s = reload(s);
      assert.equal(s.park?.left, total - turn);
      const view = displayedScene(s);
      assert.deepEqual(parkDisplay(view), p);
      assert.equal(view.cue, null);
      delete s.scene;
    }
    assert.deepEqual(s.cue, plan);
    assert(start(s, "miss", () => 0.98));
    assert.equal(parkDisplay(s), null);
    assert.deepEqual(s.cue, plan);
    finish(s);
    assert.equal(s.park, null);
    assert.equal(s.cue?.left, plan ? 7 : undefined);
  }
});

await test("リセット後の1G目は日常のまま。内部の公園を消化し、練習へ移行する", () => {
  for (const [rate, total] of [
    [0.18, 16],
    [0.92, 32],
  ]) {
    let s = initial();
    const visible = afterLive();
    for (let turn = 1; turn <= total; turn++) {
      for (const state of [s, visible])
        assert(
          start(state, turn === 1 ? "" : "miss", () =>
            turn === 1 ? rate : 0.98,
          ),
        );
      assert.equal(parkDisplay(s), null);
      assert(isDailyPlace(screenPlace(s)));
      // Only the screen differs from the visit after a live.
      const { hidden, ...draw } = s.spin!.park!;
      assert.equal(hidden, true);
      assert.deepEqual(draw, visible.spin?.park);
      s = reload(s);
      const before = beforeSettlement(s);
      finish(s);
      finish(visible);
      holdScene(s, before);
      s = reload(s);
      assert(isDailyPlace(screenPlace(displayedScene(s))));
      delete s.scene;
    }
    assert.deepEqual(s.cue, visible.cue);
    assert.equal(!!s.cue, total === 16);
    spin(s);
    assert.equal(s.park, null);
    assert.equal(s.cue?.left, total === 16 ? 7 : undefined);
  }
});

await test("公園を隠した滞在のレア役は日常の誘いから見送りへ。予定の練習は残る", () => {
  const s = initial();
  spin(s, "", 0.98);
  assert.equal(s.park?.cue, null);
  spin(s, "strong", 0.2);
  assert.equal(boostPhase(s), "first");
  assert(s.boostTalk);
  for (const phase of ["second", "miss", ""]) {
    assert(start(s, "miss", () => 0.98));
    assert.equal(boostPhase(reload(s)), phase);
    assert(isDailyPlace(screenPlace(s)));
    finish(s);
  }
  assert.equal(s.boost, 0);
  while (s.park?.left) spin(s);
  assert.equal(s.cue?.left, 8);
});

await test("ライブ終了後の1G目は公園。デバッグのリセットで日常からに戻る", () => {
  const s: GameState = { ...initial(), mode: "rush", phase: "st", left: 1 };
  spin(s);
  assert.equal(s.mode, "normal");
  assert.equal(s.since, 0);
  const next = reload(s);
  assert(start(next, "", () => 0.98));
  assert.equal(parkDisplay(next)?.turn, 1);
  const reset = resetForScene(next);
  assert(start(reset, "", () => 0.98));
  assert.equal(parkDisplay(reset), null);
  assert.equal(reset.spin?.park?.hidden, true);
});

await test("レア役とスタンプは予定を短縮せず昇格。最終ゲームの昇格も有効", () => {
  const s = preview(initial(), {
    gate: "251",
    left: "5",
    destination: "normal",
  });
  finish(s);
  assert.equal(!!s.park?.cue, false);
  spin(s, "cherry", 0.5);
  assert.equal(s.park?.cue?.prize, "");
  spin(s, "melon", 0.98);
  assert.equal(s.park?.cue?.prize, "");
  // A weak role only sends the visit to the practice.
  spin(s, "chance", 0.2);
  assert.equal(s.park?.cue?.prize, "");
  assert.equal(s.park?.left, 1);
  assert(!s.cue);
  const copy = reload(s);
  spin(copy, "strong", 0.2);
  assert.equal(copy.cue?.prize, "cz");
  assert.equal(copy.park?.left, 0);
  assert.equal(parkDisplay(copy)?.turn, 16);
  const stamped = initial();
  stamped.since = 100;
  stamped.stamps = 11;
  spin(stamped, "replay", 0.98);
  assert.equal(stamped.stamps, null);
  assert.equal(stamped.park?.left, 31);
  assert.equal(stamped.park?.cue?.prize, "");
  assert.equal(stamped.cue, null);
  spin(stamped, "middleCherry");
  assert.equal(stamped.parody?.id, "sniper");
  assert.equal(stamped.park, null);
});

await test("デバッグの行き先と赤・特別セリフを別々に設定。終盤からも復元・続行可能", () => {
  for (const gate of parkGates)
    for (const left of [1, 2, 9, 16, 19, 31, 32]) {
      for (const destination of ["normal", "practice", "cz", "high"]) {
        for (const tone of ["normal", "red", "special"]) {
          const data = {
            gate: String(gate),
            left: String(left),
            destination,
            tone,
          };
          const s = reload(preview(initial(), data));
          const p = s.spin?.park;
          assert(p);
          assert.equal(p.left, left);
          assert.equal(p.gate, gate);
          assert.equal(p.tone, tone);
          assert(!parkDisplay(s)?.quiet);
          const prize = {
            normal: undefined,
            practice: "",
            cz: "cz",
            high: "high",
          }[destination];
          assert.equal(p.cue?.prize, prize);
          finish(s);
          assert.equal(s.park?.left, left - 1);
          for (let i = 1; i < left; i++) spin(s);
          assert.equal(s.cue?.prize, prize);
          assert.equal(s.since, gate + p.total - 1);
        }
      }
    }
  const s = initial();
  spin(s, "park");
  assert.equal(s.park?.gate, 1);
  assert.equal(s.park?.left, 31);
  spin(s, "boost");
  assert.equal(s.park, null);
  spin(s, "");
  assert.equal(boostPhase(s), "second");
});

await test("通常戻りと失敗で上位の引き戻しを終了。101Gより前や公園滞在中は有効", () => {
  for (const rate of [0.98, 0.3]) {
    const s = initial();
    s.since = 99;
    s.returning = true;
    spin(s);
    assert(s.returning);
    spin(s, "", rate);
    assert(s.returning);
    while (s.park?.left) {
      assert(s.returning);
      spin(s);
    }
    if (rate === 0.3) {
      assert(s.cue && !s.cue.prize && s.returning);
      while (s.cue) spin(s);
    }
    assert.equal(s.returning, false);
  }
});

await test("直撃の煽り中は公園の背景だけを残す。通常時の予約へ戻らない", () => {
  const s = afterLive();
  spin(s, "", 0.98);
  assert(start(s, "middleCherry", () => 0.8));
  const p = parkDisplay(s);
  assert.deepEqual(p, { quiet: true, line: 0, tone: "normal", turn: 2 });
  const before = beforeSettlement(s);
  finish(s);
  holdScene(s, before);
  assert.equal(s.park, null);
  assert.equal(s.parody?.id, "sniper");
  assert.deepEqual(parkDisplay(displayedScene(reload(s))), p);
  assert(start(s, "bell"));
  assert.equal(parkDisplay(s), null);
});

await test("不正な公園残数・セリフ・ルート・進行の改変を拒否", () => {
  const s = initial();
  spin(s, "", 0.98);
  assert(start(s, "strong", () => 0.1));
  assert(stop(s, 1));
  const next = s.spin?.park;
  assert(next);
  for (const patch of [
    { gate: 0 },
    { total: 22 },
    { line: 8 },
    { gap: 3 },
    { tone: "gold" },
    { left: 15 },
    { cue: { track: "duo", left: 3, prize: "cz" } },
    { gap: 1, tone: "red" },
    { rare: 1 },
    { hidden: 1 },
  ]) {
    assert.throws(() =>
      readTransfer(
        malformed({
          s: { ...s, spin: { ...s.spin, park: { ...next, ...patch } } },
        }),
      ),
    );
    assert.throws(() =>
      readTransfer(malformed({ s: { ...s, park: { ...s.park, ...patch } } })),
    );
  }
});

await test("ローカルの開始指定は有効レバーだけで消費し、停止途中から復元できる", () => {
  const s = initial();
  spin(s, "", 0.98);
  const prefs = debugPreferences({
    debug: {
      force: "park",
      skipParkGate: true,
      details: describe("park", { gate: "401", left: "1" }).data,
    },
  });
  const old = s.coins;
  s.coins = 2;
  assert(!startDebug(s, prefs));
  assert.equal(prefs.force, "park");
  assert.equal(prefs.skipParkGate, true);
  s.coins = old;
  assert(startDebug(s, prefs, () => 0.98));
  assert.equal(s.spin?.park?.gate, 401);
  assert.equal(prefs.skipParkGate, undefined);
  assert(stop(s, 1));
  const copy = reload(s);
  assert.deepEqual(copy.spin, s.spin);
  finish(copy);
  finish(s);
  assert.deepEqual(copy, s);
});

await test("日常の移動指定は次の有効レバーでだけ規定Gの公園を省略する", () => {
  const s = initial({ place: "diner", remaining: 40, pending: false });
  const prefs = debugPreferences({ debug: { skipParkGate: true } });
  const coins = s.coins;
  s.coins = 2;
  assert(!startDebug(s, prefs));
  assert.equal(prefs.skipParkGate, true);
  s.coins = coins;
  assert(startDebug(s, prefs, () => 0.98));
  assert(!s.spin?.park);
  assert.equal(s.since, 0);
  finish(s);
  assert.equal(s.since, 1);
  assert.equal(s.daily.remaining, 39);
  assert.equal(prefs.skipParkGate, undefined);
  s.since = 100;
  assert(startDebug(s, prefs, () => 0.98));
  assert.equal(parkDisplay(s)?.turn, 1);
});
