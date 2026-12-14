import { test } from "node:test";
import assert from "node:assert/strict";
import { initial, start, stop } from "../src/engine/game.ts";
import { completeReels, symbolAt } from "../src/engine/reels.ts";
import { payoutCue } from "../src/engine/signal.ts";
import type { GameState } from "../src/engine/types.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { snapshot } from "./support.ts";

const resume = (s: GameState) => readTransfer(writeTransfer(snapshot(s))).s;
function legacySeat(s: GameState, reel: number, index: number) {
  s.positions[reel] = index;
  s.centers[reel] = symbolAt(reel, index);
  if (s.spin) s.spin.centers[reel] = s.centers[reel];
}

await test("最初のレバー前だけ旧初期配置を直し、回転中の右リールの起点は残す", () => {
  const s = initial();
  assert.deepEqual(s.positions, [6, 0, 10]);
  legacySeat(s, 2, 11);
  assert.deepEqual(resume(s), resume(initial()));
  assert(start(s, "melon", () => 0.98));
  const underway = resume(s);
  assert.deepEqual(underway.positions, [6, 0, 11]);
  assert.equal(underway.coins, 497);
  assert.equal(underway.games, 0);
  assert(stop(underway, 0));
  assert.equal(resume(underway).positions[2], 11);
});

await test("旧強セッション目は第1・第2停止からでも上段の3図柄だけで復元し、再抽選・二重払いをしない", () => {
  for (const order of [
    [0, 1, 2],
    [1, 0, 2],
    [2, 1, 0],
  ]) {
    const s = initial();
    // A previous cherry can also be the origin of the spinning reel.
    legacySeat(s, 0, 16);
    assert(start(s, "strong", () => 0.98));
    const spin = s.spin!;
    for (const reel of order) {
      assert(stop(s, reel));
      const old = structuredClone(s);
      if (spin.stopped.includes(0)) legacySeat(old, 0, 16);
      const loaded = resume(old);
      assert.deepEqual(loaded, resume(s));
      assert.deepEqual(resume(loaded), loaded);
      for (const next of order.slice(spin.stopped.length))
        assert(stop(loaded, next));
      assert.deepEqual(loaded.positions, [11, 11, 3]);
      assert.equal(loaded.lastRole, "strong");
      assert.equal(loaded.games, 1);
      assert.equal(loaded.coins, 498);
      assert.equal(loaded.pay, 1);
    }
    assert.equal(payoutCue(s, spin), "session");
  }
});

await test("旧スイカ取りこぼしの上段ベル・下段セッション目を復帰時に解消し、右の目押しをやり直さない", () => {
  for (const [times, positions] of [
    [
      [506.25, 843.75, 1518.75],
      [10, 14, 10],
    ],
    [
      [18.75, 93.75, 768.75],
      [4, 14, 10],
    ],
  ]) {
    for (const order of [
      [0, 1, 2],
      [2, 0, 1],
      [1, 2, 0],
    ]) {
      const s = initial();
      legacySeat(s, 2, 11);
      assert(start(s, "melon", () => 0.98));
      const spin = s.spin!;
      for (const reel of order) {
        assert(stop(s, reel, times[reel]));
        const old = structuredClone(s);
        if (spin.stopped.includes(2)) legacySeat(old, 2, 11);
        const loaded = resume(old);
        assert.deepEqual(loaded, resume(s));
        for (const next of order.slice(spin.stopped.length))
          assert(stop(loaded, next, times[next]));
        assert.deepEqual(loaded.positions, positions);
        assert.equal(loaded.lastRole, "miss");
        assert.equal(loaded.pay, 0);
        assert.equal(loaded.coins, 497);
      }
      assert.equal(payoutCue(s, spin), "");
    }
  }
});

await test("チェリーを揃えたときの音と2枚の払出を維持し、成立外や複合形では入賞させない", () => {
  const s = initial();
  assert(start(s, "cherry", () => 0.98));
  const spin = s.spin!;
  for (const [i, ms] of [243.75, 800, 1400].entries()) assert(stop(s, i, ms));
  assert.deepEqual(s.positions, [16, 10, 5]);
  assert.equal(s.pay, 2);
  assert.equal(payoutCue(s, spin), "cherry");
  assert.deepEqual(resume(s).positions, s.positions);
  for (const [positions, role] of [
    [[16, 11, 3], "cherry"],
    [[16, 11, 3], "strong"],
    [[16, 10, 5], "strong"],
    [[11, 11, 3], "cherry"],
    [[10, 14, 11], "melon"],
    [[4, 14, 11], "chance"],
  ] as const) {
    s.positions = [...positions];
    assert.equal(completeReels(s, { ...spin, role }), "miss");
  }
});
