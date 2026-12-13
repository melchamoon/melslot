import { test } from "node:test";
import assert from "node:assert/strict";
import { startDebug, finishDebug } from "../src/debug/draw.ts";
import { debugPreferences } from "../src/debug/preferences.ts";
import { describe } from "../src/debug/draw-plans.ts";
import { categories } from "../src/debug/draw-fields.ts";
import { initial, stop } from "../src/engine/game.ts";
import { flags } from "../src/engine/rules.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { level } from "../src/engine/rush.ts";
import type { DebugPreferences } from "../src/debug/preferences.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";

function queued(force: Flag, input: Record<string, string> = {}) {
  const { plan, data } = describe(force, input);
  return debugPreferences({
    debug: { force, details: plan ? data : undefined },
  });
}
function restored(s: GameState, debug: DebugPreferences) {
  const saved = readTransfer(
    writeTransfer({ s, debug, sound: false, levels: {} }),
  );
  assert(saved.debug);
  return { s: saved.s, debug: saved.debug };
}
function complete(s: GameState, debug: DebugPreferences) {
  for (const i of [0, 1, 2])
    if (s.spin && !s.spin.stopped.includes(i)) assert(stop(s, i));
  finishDebug(s, debug);
}
function setup(flag: Flag, config: Record<string, string> = {}) {
  const s = initial();
  const prefs = queued(flag, config);
  assert(startDebug(s, prefs, () => 0.97));
  assert(stop(s, 2));
  const save = restored(s, prefs);
  complete(save.s, save.debug);
  return restored(save.s, save.debug).s;
}

await test("全フラグが一つの種類に属し、候補の変更だけで予約や抽選を確定しない", () => {
  const keys = Object.values(categories).flatMap(([, list]) => list);
  assert.deepEqual(keys.sort(), Object.keys(flags).sort());
  assert.deepEqual(categories.cherry[1], ["cherry", "middleCherry"]);
  for (const flag of keys) {
    const prefs = queued(flag);
    const s = initial();
    const { debug } = restored(s, prefs);
    assert.deepEqual(debug, prefs);
    assert(startDebug(s, debug, () => 0.97));
    assert.equal(debug.force, "");
    assert.equal(debug.details, undefined);
    assert.equal(s.forced, 1);
    const pause = restored(s, debug);
    complete(pause.s, pause.debug);
    assert.equal(pause.debug.inFlight, undefined);
    assert.equal(restored(pause.s, pause.debug).s.games, 1);
  }
});

await test("高確・練習・後半・3G楽曲は途中G、目盛り色と抽選結果を復元", () => {
  assert.equal(setup("boost", { boost: "17" }).boost, 17);
  const s = setup("retry16", {
    game: "14",
    hint: "3",
    prize: "high",
    track: "guitar",
    mark0: "1",
    mark1: "2",
    mark4: "3",
  });
  assert.equal(s.cue?.left, 3);
  assert.equal(s.cue?.prize, "high");
  assert.equal(s.cue?.course?.continued, "retry");
  assert.equal(s.cue?.course?.fixedTrack, "guitar");
  assert.equal(s.cue?.course?.nextHint, 3);
  assert.deepEqual(s.cue?.course?.marks, [1, 2, 0, 0, 3]);
  const song = setup("songDrum", { game: "16", songGame: "2", prize: "" });
  assert.equal(song.cue?.track, "drum");
  assert.equal(song.cue?.left, 2);
  assert.equal(song.cue?.prize, "");
  assert.equal(song.cue?.course?.target, 16);
  assert.equal(song.lastClip, "");
});
await test("詳細CZのレバーで指定G、成立役、ロック、担当を確定。通常突入の選択も可能", () => {
  const s = initial();
  const config = queued("high", {
    game: "6",
    result: "now",
    role: "cherry",
    lock: "3",
    color: "red",
    actor: "N",
  });
  assert(startDebug(s, config, () => 0.97));
  assert.equal(s.mode, "cz");
  assert(s.high);
  assert.equal(s.left, 3);
  assert.equal(s.spin?.event, "pass");
  assert.equal(s.spin?.role, "cherry");
  assert.equal(s.spin?.lock, 3);
  assert.equal(s.spin?.session?.first, "red");
  assert.equal(s.spin?.session?.actor, "N");
  assert.deepEqual(restored(s, config).s.spin, s.spin);
  const regular = debugPreferences({ debug: { force: "high" } });
  const t = initial();
  assert(startDebug(t, regular));
  assert.equal(t.mode, "normal");
  complete(t, regular);
  assert.equal(t.mode, "cz");
  assert.equal(t.left, 8);
  assert(t.high);
  const upper = initial();
  assert(startDebug(upper, queued("extra", { result: "revive" }), () => 0.97));
  assert.equal(upper.left, 1);
  assert.equal(upper.spin?.session?.reveal, "revive");
});
await test("残高不足や回転途中は予約を消費せず、次回予約と適用中のAT詳細を別に復元", () => {
  const s = initial();
  const prefs = queued("top", {
    track: "guitar",
    phase: "st",
    left: "7",
    points: "990",
    skill3: "2",
    doubleNext: "on",
  });
  s.coins = 1;
  assert.equal(startDebug(s, prefs), false);
  assert.equal(prefs.force, "top");
  s.coins = 500;
  assert(startDebug(s, prefs, () => 0.97));
  assert(stop(s, 1));
  prefs.force = "boost";
  prefs.details = queued("boost", { boost: "25" }).details;
  assert.equal(startDebug(s, prefs), false);
  const saved = restored(s, prefs);
  complete(saved.s, saved.debug);
  assert.equal(saved.s.mode, "rush");
  assert.equal(saved.s.phase, "st");
  assert.equal(saved.s.track, "guitar");
  assert.equal(saved.s.points, 990);
  assert(saved.s.doubleNext);
  assert.deepEqual(
    [0, 1, 2, 3].map((i) => level(saved.s, i)),
    [1, 2, 2, 2],
  );
  assert.equal(saved.s.left, 7);
  assert.equal(saved.debug.force, "boost");
  assert(startDebug(saved.s, saved.debug));
  complete(saved.s, saved.debug);
  assert.equal(saved.s.boost, 25);
  assert.equal(saved.s.forced, 2);
  assert.equal(saved.debug.force, "");
  assert.equal(saved.debug.inFlight, undefined);
});
await test("HOLDとボーナス残数、PUSH通常継続、特化途中からの開始に対応", () => {
  const hold = setup("hold", {
    rank: "top",
    hold: "double",
    part: "2",
    holdLeft: "1",
  });
  assert.deepEqual(hold.hold, { prize: "double", left: 1, part: 2 });
  const bonus = setup("blue", {
    fixed: "fixed",
    left: "91",
    phase: "st",
    resume: "4",
    accel: "2",
    accelLeft: "3",
  });
  assert.equal(bonus.left, 91);
  assert.equal(bonus.attack, null);
  assert.equal(bonus.accel, 2);
  assert.equal(bonus.accelLeft, 3);
  assert.equal(bonus.resume, 4);
  assert.equal(setup("blue").attack?.kind, "blue");
  assert.equal(setup("countdown").attack?.kind, "countdown");
  const legend = setup("legend", { left: "4" });
  assert.equal(legend.left, 4);
  assert.equal(legend.mode, "legend");
});
await test("改変された設定・形式違いの値は復元せず、設定が別の種類に混ざらない", () => {
  const valid = queued("boost", { boost: "7" });
  for (const details of [
    { boost: 7 },
    { boost: "0" },
    { boost: "33" },
    { boost: "<img>" },
    [],
    {},
  ]) {
    const prefs = debugPreferences({ debug: { ...valid, details } });
    assert.equal(prefs.details, undefined);
  }
  assert.equal(
    debugPreferences({
      debug: { force: "middleCherry", details: valid.details },
    }).details,
    undefined,
  );
  assert.equal(
    debugPreferences({
      debug: { inFlight: { flag: "__proto__", details: {} } },
    }).inFlight,
    undefined,
  );
});
