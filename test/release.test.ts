import test from "node:test";
import assert from "node:assert/strict";
import { initial, start, stop } from "../src/engine/game.ts";
import { prepareCZ } from "../src/engine/session-cz.ts";
import { lockCabinet } from "../src/release.ts";
import { debugPreferences } from "../src/debug/preferences.ts";
import { AutoPlay } from "../src/debug/auto.ts";

await test("本番では設定を固定し、確定した通常抽選は途中の停止順も保持", () => {
  const state = initial();
  start(state, "", () => 0.97);
  stop(state, 2);
  const roll = structuredClone(state.spin);
  state.setting = 6;
  lockCabinet(state);
  assert.equal(state.setting, 1);
  assert.deepEqual(state.spin, roll);
  assert.equal(state.coins, 497);
});

await test("ローカルで回転中だった強制当選を持ち込んでも、投入済みの3枚を二重に使わない", () => {
  for (const flag of [
    "blue",
    "legend",
    "premium",
    "finale",
    "cz",
    "at",
    "",
  ] as const) {
    const s = initial();
    s.setting = 6;
    start(s, flag, () => 0.98);
    stop(s, 0);
    lockCabinet(s);
    assert.equal(s.setting, 1);
    assert.equal(s.forced, 0);
    assert.equal(s.spin, null);
    assert.equal(s.bet, true);
    assert.equal(s.games, 0);
    assert(start(s, "", () => 0.98));
    for (const i of [1, 0, 2]) stop(s, i);
    assert.equal(s.totalIn, 3);
    assert.equal(s.coins, 497);
    assert.equal(s.mode, "normal");
    assert.equal(s.games, 1);
    assert.equal(s.hits, 0);
  }
});

await test("旧形式でも台設定6から始まった回転は本番に引き継がない", () => {
  const s = initial();
  s.setting = 6;
  start(s, "", () => 0.97);
  assert(s.spin);
  Reflect.deleteProperty(s.spin, "setting");
  lockCabinet(s);
  assert.equal(s.setting, 1);
  assert.equal(s.spin, null);
  assert.equal(s.bet, true);
  assert.equal(s.coins, 497);
});

await test("無料リプレイの強制当選だけを取り消し、過去の履歴は保持", () => {
  const s = initial();
  start(s, "replay", () => 0.98);
  for (const i of [1, 0, 2]) stop(s, i);
  start(s, "premium");
  lockCabinet(s);
  assert(s.replay);
  assert(!s.bet);
  assert.equal(s.forced, 1);
  assert.equal(s.games, 1);
  assert(start(s, "", () => 0.98));
  assert.equal(s.coins, 497);
  assert.equal(s.totalIn, 3);
  assert.equal(s.spin?.betCost, 0);
});

await test("旧ローカル版の予約とオート設定を移し、未知の値は無効にする", () => {
  const prefs = { autoSpeed: 4, autoLimit: 30, autoPause: "premium" };
  assert.deepEqual(debugPreferences({ s: prefs, force: "blue" }), {
    ...prefs,
    force: "blue",
  });
  assert.deepEqual(
    debugPreferences({ debug: { ...prefs, force: "at" }, force: "blue" }),
    { ...prefs, force: "at" },
  );
  assert.deepEqual(
    debugPreferences({
      debug: {
        force: "toString",
        autoPause: "constructor",
        autoLimit: 2,
        autoSpeed: "4",
      },
    }),
    { autoSpeed: 1, autoLimit: 0, autoPause: "never", force: "" },
  );
});

await test("オート停止で次回予定を破棄し、再開時は現在の回転数から数える", () => {
  const s = initial();
  const auto = new AutoPlay();
  const pace = {
    lock: false,
    movie: false,
    recap: false,
  };
  auto.begin(0, 10);
  assert.equal(auto.delay(s, 1, pace, 0), 320);
  assert.equal(auto.delay(s, 1, pace, 700), 0);
  auto.stop();
  assert.equal(auto.nextAt, 0);
  assert.equal(auto.delay(s, 1, pace, 800), undefined);
  auto.begin(7, 10);
  assert.equal(auto.target, 17);
  assert.equal(auto.delay(s, 4, pace, 900), 80);
  s.games = 16;
  auto.result(s, "never");
  assert(auto.running);
  s.games++;
  auto.result(s, "never");
  assert(!auto.running);
});

const directCZ = {
  kind: "extra",
  game: 5,
  result: "passed",
  lock: "auto",
  color: "auto",
  actor: "auto",
} as const;

await test("詳細CZの途中で本番へ移すと投入と履歴を保持し、直前の通常・前兆・AT・特化に戻る", () => {
  for (const flag of ["miss", "practice8", "at", "legend"] as const) {
    const s = initial();
    start(s, flag, () => 0.99);
    for (const i of [1, 0, 2]) stop(s, i);
    const settled = structuredClone(s);
    prepareCZ(s, { ...directCZ, kind: flag === "miss" ? "extra" : "high" });
    assert(start(s, "miss"));
    stop(s, 0);
    stop(s, 1);
    assert(s.passed);
    const saved = structuredClone(s);
    lockCabinet(saved);
    assert.deepEqual(saved, {
      ...settled,
      // The local lever already played this cue. A regular redraw cannot repeat it.
      verdict: null,
      bonusNotice: flag === "at" || flag === "legend" ? settled.verdict : null,
      totalIn: settled.totalIn + 3,
      coins: settled.coins - 3,
      bet: true,
    });
    assert(start(saved, "", () => 0.99));
    assert.equal(saved.totalIn, settled.totalIn + 3);
    assert.equal(saved.coins, settled.coins - 3);
  }
});

await test("CZ直行時にリプレイを失わず、CZ確定後には本番で巻き戻さない", () => {
  const s = initial();
  start(s, "replay");
  for (const i of [0, 1, 2]) stop(s, i);
  const before = structuredClone(s);
  prepareCZ(s, directCZ);
  assert(start(s, "", () => 0.99));
  assert(s.spin?.forced);
  stop(s, 1);
  const unfinished = structuredClone(s);
  lockCabinet(unfinished);
  assert.deepEqual(unfinished, before);
  stop(s, 2);
  stop(s, 0);
  assert.equal(s.mode, "rush");
  assert(s.upper);
  assert.equal(s.left, 50);
  const settled = structuredClone(s);
  lockCabinet(s);
  assert.deepEqual(s, settled);
});
