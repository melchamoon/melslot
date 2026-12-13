import { test } from "node:test";
import assert from "node:assert/strict";
import { initial, start, stop } from "../src/engine/game.ts";
import { signalFor } from "../src/engine/signal.ts";
import { writeTransfer, readTransfer } from "../src/storage.ts";
import { snapshot } from "./support.ts";

await test("先バレは外れる予告やHOLDも対象にし、一発告知は当選まで待つ", () => {
  const s = initial();
  s.since = 749;
  start(s, "miss", () => 0.5);
  assert.equal(s.spin?.cue?.prize, "");
  assert.equal(signalFor(s), "");
  s.signal = "early";
  assert.equal(signalFor(s), "headsUp");
  s.signal = "win";
  assert.equal(signalFor(s), "");
  for (const i of [0, 1, 2]) stop(s, i);
  start(s, "miss", () => 0.99);
  s.signal = "early";
  assert.equal(signalFor(s), "");
  const t = initial();
  t.mode = "rush";
  t.left = 20;
  t.phase = "intro";
  t.track = "drum";
  start(
    t,
    "melon",
    (() => {
      const draws = [0.95, 0.1];
      return () => draws.shift() ?? 0.5;
    })(),
  );
  assert.equal(t.spin?.rush?.hold?.prize, "");
  t.signal = "early";
  assert.equal(signalFor(t), "headsUp");
  t.signal = "win";
  assert.equal(signalFor(t), "");
});
await test("CZ内の一発告知は成功を発表する次レバーだけ。停止位置と結果は不変", () => {
  const s = initial();
  s.mode = "cz";
  s.left = 8;
  s.signal = "win";
  start(s, "strong");
  const first = structuredClone(s);
  assert.equal(signalFor(s), "");
  assert.deepEqual(first, s);
  stop(s, 1);
  assert.equal(signalFor(s), "");
  const saved = readTransfer(writeTransfer(snapshot(s))).s;
  assert.equal(signalFor(saved), "");
  stop(saved, 2);
  stop(saved, 0);
  assert.equal(signalFor(saved), "");
  assert.equal(saved.bonusType, "opening");
  assert.equal(saved.left, 100);
  start(saved, "strong");
  assert.equal(signalFor(saved), "victory");
  const next = readTransfer(writeTransfer(snapshot(saved))).s;
  assert.equal(signalFor(next), "victory");
  for (const i of [2, 0, 1]) assert(stop(next, i));
  assert.equal(signalFor(next), "");
  assert(start(next, "miss"));
  assert.equal(signalFor(next), "");
});
await test("告知と選曲の設定が欠損または不正なら標準に戻す", () => {
  const s = initial();
  s.setlist = "rush";
  s.signal = "early";
  const stored = writeTransfer(snapshot(s));
  const restored = readTransfer(stored).s;
  assert.equal(restored.signal, "early");
  assert.equal(restored.setlist, "rush");
  const old = JSON.parse(stored);
  delete old.data.s.signal;
  old.data.s.setlist = "bonus";
  assert.equal(readTransfer(JSON.stringify(old)).s.setlist, "auto");
  old.data.s.setlist = "__proto__";
  const safe = readTransfer(JSON.stringify(old)).s;
  assert.equal(safe.signal, "normal");
  assert.equal(safe.setlist, "auto");
});

await test("STの先バレは2〜5Gの新規発展で点灯し、物語の続きでは繰り返さない", () => {
  for (const [total, draw] of [
    [2, 0.25],
    [3, 0.254],
    [4, 0.252],
    [5, 0.285],
  ] as const) {
    const s = initial();
    s.mode = "rush";
    s.phase = "st";
    s.left = 10;
    s.signal = "early";
    assert(start(s, "replay", () => draw));
    assert.equal(s.spin?.rush?.hold?.left, total);
    assert.equal(signalFor(s), "headsUp");
    for (const i of [0, 1, 2]) assert(stop(s, i));
    assert.equal(s.hold?.left, total);
    assert(start(s, "miss", () => 0.98));
    assert.equal(signalFor(s), "");
  }
});
