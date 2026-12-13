import assert from "node:assert/strict";
import test from "node:test";
import { initial, start, stop } from "../src/engine/game.ts";
import { tapNote, total } from "../src/engine/attack.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { beforeBlue } from "./blue-flow.ts";
import { snapshot } from "./support.ts";

await test("旧保存で当選済みの青7。通常と上位で確定動画だけを切り替え、当選役と7音・押し順・特典を保つ", () => {
  for (const upper of [false, true]) {
    const s = readTransfer(writeTransfer(snapshot(beforeBlue(upper)))).s;
    const { coins, hits, top, spin } = s;
    assert.equal(s.lastClip, "");
    assert.equal(s.movies.premium, undefined);
    assert.equal(s.movies.blue, undefined);
    assert.equal(spin?.forced, false);
    assert.equal(spin?.attack?.kind, "blue");
    assert.deepEqual(spin?.attack?.notes, Array(7).fill(70));
    assert(stop(s, 1));
    const clip = upper ? "premium" : "blue";
    assert.equal(s.lastClip, clip);
    assert.equal(s.movies[clip], 1);
    assert.equal(s.movies[upper ? "blue" : "premium"], undefined);
    assert.equal(s.bonusType, "blue");
    assert.equal(s.message, "BLUE BONUS");
    assert.equal(s.history[0].label, "BLUE BONUS");
    assert.equal(s.lastRole, "bell");
    assert.deepEqual(s.verdict, {
      won: true,
      kind: "blue",
      clip,
      story: "unison",
      guaranteed: true,
    });
    assert.deepEqual(s.centers, spin.centers);
    assert.equal(s.meters[s.setting].blue, 1);
    assert.equal(s.meters[s.setting].premium, 0);
    assert.equal(s.hits, hits + 1);
    assert.equal(s.top, top);
    assert.equal(s.pay, 15);
    assert.equal(s.coins, coins + 15);
    assert.equal(s.accel, 1);
    assert.equal(s.accelLeft, 5);
    assert.equal(s.resume, upper ? 49 : 50);
    assert.deepEqual(s.attack, spin?.attack);
    assert.equal(s.left, total(s.attack));
    const restored = readTransfer(writeTransfer(snapshot(s))).s;
    assert.equal(restored.movies[clip], 1);
    assert.equal(restored.bonusType, "blue");
    for (let i = 0; i < 7; i++) assert.equal(tapNote(restored), 70);
    assert.equal(restored.left, 490);
    assert.equal(restored.coins, s.coins);
    assert.equal(restored.games, s.games);
    assert.deepEqual(restored.verdict, s.verdict);
    assert(start(restored, "bell", () => 0.97));
    assert.equal(restored.verdict, null);
    assert.deepEqual(restored.centers, [7, 7, 7]);
  }
});

await test("デバッグのプレミアは従来どおり500枚・超加速の専用ボーナス", () => {
  const s = initial();
  assert(start(s, "premium", () => 0.01));
  for (const i of [1, 0, 2]) assert(stop(s, i));
  assert.equal(s.bonusType, "premium");
  assert.equal(s.lastClip, "premium");
  assert.equal(s.left, 500);
  assert.equal(s.accel, 2);
  assert.equal(s.attack, null);
  assert.equal(s.top, 1);
  assert.equal(s.forced, 1);
});
