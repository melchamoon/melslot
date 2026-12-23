import assert from "node:assert/strict";
import test from "node:test";
import { presetOf, tiles } from "../src/debug/catalog.ts";
import { staysInPlay } from "../src/debug/draw-fields.ts";
import { describe } from "../src/debug/draw-plans.ts";
import { enterZone, startDebug, startsAtLever } from "../src/debug/draw.ts";
import { debugPreferences } from "../src/debug/preferences.ts";
import { needsSceneReset, resetForScene } from "../src/debug/scenes.ts";
import { boostPhase } from "../src/engine/boost.ts";
import { initial } from "../src/engine/game.ts";
import type { Flag } from "../src/engine/types.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";

const miss = () => 0.98;
function enter(flag: Flag, input?: Record<string, string>, s = initial()) {
  const details = input && describe(flag, input).data;
  const prefs = debugPreferences({ debug: { force: flag, details } });
  return { s, prefs, moved: enterZone(s, prefs, miss) };
}

await test("小役と目盛りの色以外は、押した時点で移動するか、次のレバーで始まる", () => {
  for (const tile of tiles.values()) {
    if (staysInPlay(tile.flag)) continue;
    const details = presetOf(tile);
    const { s, prefs, moved } = enter(tile.flag, details);
    const plan = details && describe(tile.flag, details).plan;
    assert.equal(moved, !startsAtLever(tile.flag, plan), tile.key);
    assert.equal(prefs.force, moved ? "" : tile.flag, tile.key);
    assert.equal(prefs.inFlight, undefined, tile.key);
    assert.equal(s.spin, null, tile.key);
    assert.equal(needsSceneReset(s), moved, tile.key);
    // The screen opens now unless an award is waiting for its lever.
    assert.equal(!!s.scene, !!s.verdict, tile.key);
    const saved = readTransfer(
      writeTransfer({ s, debug: prefs, sound: false, levels: {} }),
    );
    assert.deepEqual(saved.debug, prefs, tile.key);
    assert.equal(saved.s.mode, s.mode, tile.key);
    assert(startDebug(saved.s, saved.debug, miss), tile.key);
  }
});
await test("押した直後の台は、選んだ場所と残りGになっている", () => {
  const room = enter("boost").s;
  assert.equal(boostPhase(room), "stage");
  assert.equal(room.boost, 32);
  assert.equal(room.games, 0);
  assert.equal(
    enter("boost", { boostPhase: "stage", boost: "17" }).s.boost,
    17,
  );
  assert(enter("park").s.park?.left);
  assert.equal(enter("practice8").s.cue?.left, 8);
  assert.equal(enter("songDrum").s.cue?.track, "drum");
  const live = enter("at", { phase: "main", left: "21" }).s;
  assert.equal(live.mode, "rush");
  assert.equal(live.left, 21);
  assert.equal(enter("judge").s.judge?.step, "win");
  assert.equal(enter("legend").s.verdict?.kind, "legend");
  assert.equal(enter("finale").s.mode, "finale");
  for (const kind of ["cz", "high", "extra"] as const)
    assert.equal(enter(kind).s.verdict?.won, true, kind);
});
await test("会話から始める高確と、開始Gを選ぶセッション・公園は次のレバーに残す", () => {
  for (const [flag, input] of [
    ["boost", { boostPhase: "first" }],
    ["boost", { boostPhase: "stage", boostEnd: "practice" }],
    ["cz", { game: "4" }],
    ["park", { gate: "101" }],
  ] as const) {
    const { s, prefs, moved } = enter(flag, input);
    assert.equal(moved, false);
    assert.equal(prefs.force, flag);
    assert.deepEqual([s.games, s.coins], [0, 500]);
  }
});
await test("別のボーナス中からでも移動先だけが残り、メダルが足りなければ予約のまま待つ", () => {
  const from = enter("judge").s;
  const { s } = enter("practice8", undefined, resetForScene(from));
  assert.equal(s.judge, null);
  assert.equal(s.mode, "normal");
  assert.equal(s.hits, from.hits);
  const { moved, prefs } = enter("at", undefined, { ...initial(), coins: 0 });
  assert.equal(moved, false);
  assert.equal(prefs.force, "at");
});
