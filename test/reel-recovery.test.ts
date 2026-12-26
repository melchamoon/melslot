import { lengths } from "../src/engine/parody-lengths.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { initial, start, stop } from "../src/engine/game.ts";
import {
  completeReels,
  period,
  stopCount,
  symbolAt,
  winningRows,
  wrap,
} from "../src/engine/reels.ts";
import { payoutCue } from "../src/engine/sound-cues.ts";
import type { GameState } from "../src/engine/types.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { progress, toggle } from "../src/skills/progress.ts";
import { enterBonus, snapshot } from "./support.ts";

const resume = (s: GameState) => readTransfer(writeTransfer(snapshot(s))).s;
await test("逆の色で止めたナビの第1停止だけを補助し、切替・復元後も成否を変えない", () => {
  for (const enabled of [false, true]) {
    let s = initial();
    s.games = 400;
    progress(s).levels = { waitCut: 1, autoAim: 1 };
    if (!enabled) toggle(s, "autoAim");
    enterBonus(s, "bonus");
    assert(start(s, "bell", () => 0.0625));
    assert.deepEqual(s.spin?.nav, [1, 0, 2]);
    assert(stop(s, 1, 1068.75));
    assert.equal(s.spin?.answer?.seven, "red");
    assert.equal(s.positions[1], 18);
    assert.equal(s.spin?.assistedBell, enabled || undefined);
    toggle(s, "autoAim");
    s = resume(s);
    assert.equal(s.spin?.answer?.seven, "red");
    assert(stop(s, 0, 1293.75));
    s = resume(s);
    assert(stop(s, 2, 1518.75));
    assert.equal(s.pay, enabled ? 15 : 1);
  }
});

await test("ナビなしのベルは目押しの達人でも補助せず、補助済みの不正な保存を拒否する", () => {
  const s = initial();
  s.games = 400;
  progress(s).levels = { waitCut: 1, autoAim: 1, aimMaster: 1 };
  assert(start(s, "bell", () => 0.0625));
  assert.equal(s.spin?.nav, null);
  assert(stop(s, 1, period));
  assert.equal(s.spin?.assistedBell, undefined);
  const bad = structuredClone(s);
  bad.spin!.assistedBell = true;
  assert.throws(() => resume(bad), /invalid reels/);
  assert(stop(s, 0, period * 2));
  assert(stop(s, 2, period * 3));
  assert.equal(s.pay, 1);
});

function setPosition(s: GameState, reel: number, index: number) {
  s.positions[reel] = index;
  s.centers[reel] = symbolAt(reel, index);
  if (s.spin) s.spin.centers[reel] = s.centers[reel];
}

await test("強セッション目の自動停止は第1・第2停止からでも上段の3図柄で復元し、再抽選・二重払いをしない", () => {
  for (const order of [
    [0, 1, 2],
    [1, 0, 2],
    [2, 1, 0],
  ]) {
    const s = initial();
    // A previous cherry can also be the origin of the spinning reel.
    setPosition(s, 0, 16);
    assert(start(s, "strong", () => 0.98));
    const spin = s.spin!;
    for (const reel of order) {
      assert(stop(s, reel));
      const old = structuredClone(s);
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
    assert.equal(payoutCue(s, spin), "strongSession");
  }
});

await test("右下の代用赤7は復帰しても保持し、左の取りこぼしと入賞を区別する", () => {
  for (const [times, positions, pay] of [
    [[506.25, 843.75, 1518.75], [12, 14, 7], 0],
    [[18.75, 93.75, 768.75], [4, 14, 7], 5],
  ] as const) {
    for (const order of [
      [0, 1, 2],
      [2, 0, 1],
      [1, 2, 0],
    ]) {
      const s = initial();
      setPosition(s, 2, 11);
      assert(start(s, "melon", () => 0.98));
      const spin = s.spin!;
      for (const reel of order) {
        assert(stop(s, reel, times[reel]));
        const old = structuredClone(s);
        const loaded = resume(old);
        assert.deepEqual(loaded, resume(s));
        for (const next of order.slice(spin.stopped.length))
          assert(stop(loaded, next, times[next]));
        assert.deepEqual(loaded.positions, positions);
        assert.equal(loaded.lastRole, pay ? "melon" : "miss");
        assert.equal(loaded.pay, pay);
        assert.equal(loaded.coins, 497 + pay);
      }
      assert.equal(payoutCue(s, spin), pay ? "melon" : "");
    }
  }
});

await test("チェリーを揃えたときの音と2枚の払出を維持し、成立外や複合形では入賞させない", () => {
  const s = initial();
  assert(start(s, "cherry", () => 0.98));
  const spin = s.spin!;
  for (const [i, ms] of [243.75, 800, 1400].entries()) assert(stop(s, i, ms));
  assert.deepEqual(s.positions, [16, 18, 10]);
  assert.equal(s.pay, 2);
  assert.equal(payoutCue(s, spin), "cherry");
  assert.deepEqual(resume(s).positions, s.positions);
  for (const [positions, role] of [
    [[16, 11, 3], "cherry"],
    [[16, 10, 5], "strong"],
    [[11, 11, 3], "cherry"],
    [[10, 14, 11], "melon"],
    [[4, 14, 11], "chance"],
    [[4, 14, 5], "melon"],
    [[4, 14, 7], "miss"],
  ] as const) {
    s.positions = [...positions];
    assert.equal(completeReels(s, { ...spin, role }), "miss");
  }
});

await test("中段チェリーは全停止順・途中復元で15枚。チェリーを外すと右上がりのリプレイで入賞", () => {
  for (const order of ["012", "021", "102", "120", "201", "210"]) {
    for (const missed of [-1, 0, 1, 2]) {
      let s = initial();
      assert(start(s, "middleCherry", () => 0.9));
      const targets = [17, 12, 0];
      for (const digit of order) {
        const i = Number(digit);
        const from = wrap(targets[i] + (i === missed ? 5 : 0));
        const elapsed = (wrap(s.positions[i] - from) * period) / stopCount;
        assert(stop(s, i, elapsed));
        assert(wrap(from - s.positions[i]) <= 4);
        s = resume(s);
        if (s.spin) assert.equal(s.pay, 0);
      }
      // The BARs join in only after the left reel.
      if (missed === -1 && order[0] === "0")
        assert.deepEqual(s.positions, targets);
      assert.deepEqual(
        s.positions.map((_, i) =>
          winningRows(s.lastRole, s.common, i, s.positions),
        ),
        missed === 0 ? [[1], [0], [-1]] : [[0], [], []],
      );
      assert.equal(s.lastRole, "middleCherry");
      assert.equal(s.pay, 15);
      assert.equal(s.totalOut, 15);
      assert.equal(s.coins, 512);
      assert.equal(s.games, 1);
      // A missed cherry keeps its promise.
      assert(s.parody);
      assert.deepEqual(s.pledge, {
        left: lengths[s.parody.id] - 1,
        award: "judge",
      });
      assert.deepEqual(resume(s), s);
    }
  }
});

await test("左下からスイカが揃う下段・右上がりは入賞形から除外し、不整合な停止履歴を拒否する", () => {
  for (const [center, right] of [
    [13, 12],
    [14, 4],
  ]) {
    const s = initial();
    assert(start(s, "middleCherry", () => 0.9));
    assert(stop(s, 1));
    assert(stop(s, 2));
    setPosition(s, 1, center);
    setPosition(s, 2, right);
    assert.throws(() => resume(s), /invalid reels/);
    const spin = s.spin;
    setPosition(s, 0, 17);
    assert(spin);
    assert.equal(completeReels(s, spin), "miss");
  }
});
