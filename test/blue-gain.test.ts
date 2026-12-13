import assert from "node:assert/strict";
import test from "node:test";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import { decideJudge } from "../src/engine/live-judge.ts";
import { blueGainCue, blueTotal, payoutCue } from "../src/engine/signal.ts";
import type { JudgeKind } from "../src/engine/types.ts";
import { judgeFrame } from "../src/judge-frame.ts";
import { cabinetPlayer } from "../src/samples.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { snapshot } from "./support.ts";

function judged(kind: JudgeKind) {
  const s = initial();
  for (const flag of ["judge", "miss", "miss"] as const) {
    assert(start(s, flag, () => 0.98));
    assert.equal(blueGainCue(s, 0), "");
    for (const i of [2, 0, 1]) {
      assert(stop(s, i));
      assert.equal(blueGainCue(s, 0), "");
    }
  }
  assert(decideJudge(s, () => 0, kind));
  assert.equal(s.judge?.kind, kind);
  assert.equal(blueGainCue(s, 0), "");
  return s;
}

await test("青7は各上乗せで1音。300枚を超えて継続し、最終第3停止の加算も鳴る", () => {
  for (const end of ["bell", "miss"] as const) {
    let s = judged("blue");
    let total = 0;
    function input(action: () => boolean, accepted: boolean, gain = 0) {
      const before = blueTotal(s);
      assert.equal(action(), accepted);
      assert.equal(blueGainCue(s, before), gain ? "skillUp" : "");
      total += gain;
      assert.equal(blueTotal(s), total);
      if (!gain) return;
      assert.equal(judgeFrame(s, false, true)?.value, total);
      s = readTransfer(writeTransfer(snapshot(s))).s;
      assert.equal(blueTotal(s), total);
      assert.equal(blueGainCue(s, total), "");
    }
    input(() => maxBet(s), true);
    input(() => maxBet(s), false);
    for (const [role, gain] of [
      ["miss", 50],
      ["bell", 25],
      ["common", 5],
      ["replay", 10],
      [end, 15],
    ] as const) {
      input(() => start(s, role, () => (gain - 1) / 50), true, gain);
      input(() => start(s, "miss"), false);
      const order = s.spin?.nav ?? [2, 0, 1];
      for (const i of order) {
        const spin = s.spin;
        assert(spin);
        input(() => stop(s, i), true, gain);
        if (!s.spin && (role === "bell" || role === "common"))
          assert.equal(payoutCue(s, spin), "bell");
        input(() => stop(s, i), false);
      }
      if (s.amount) assert.equal(s.amount.value, total);
    }
    assert.equal(s.amount, null);
    assert.deepEqual(s.amountResult, { kind: "blue", value: 420, last: 15 });
    input(() => maxBet(s), true);
    const previous = blueTotal(s);
    assert(start(s, "bell", () => 0.9));
    assert.equal(blueGainCue(s, previous), "");
    assert.equal(blueTotal(s), 0);
    for (const i of [0, 1, 2]) {
      assert(stop(s, i));
      assert.equal(blueGainCue(s, 0), "");
    }
  }
});

await test("赤7とダブルの払い出し開始では青の加算音を鳴らさない", () => {
  for (const kind of ["bonus", "double"] as const) {
    const s = judged(kind);
    assert(start(s, "bell", () => 0.3));
    assert.equal(blueGainCue(s, 0), "");
    for (const i of [2, 1, 0]) {
      assert(stop(s, i));
      assert.equal(blueGainCue(s, 0), "");
    }
  }
});

await test("青の4操作を連打しても前の加算音だけをフェードし、3打音と入賞音を残す", () => {
  const hits: string[] = [];
  const stopped: [number, number][] = [];
  const player = cabinetPlayer<{ duration: number; name: string }, null>(
    (receive) => {
      for (const name of ["skillUp", "reelStop", "bell"] as const)
        receive(name, { level: 1, buffer: { name, duration: 1 } });
      return Promise.resolve();
    },
    (_, { buffer, level }) => {
      assert.equal(level, 1);
      const index = hits.push(buffer.name);
      return (seconds) => stopped.push([index, seconds]);
    },
    () => 0,
  );
  const s = judged("blue");
  assert(start(s, "common", () => 0.5));
  const spin = s.spin;
  assert(spin);
  let previous = 0;
  for (const i of [-1, 0, 1, 2]) {
    if (i >= 0) {
      assert(stop(s, i));
      player.playCue("reelStop", null);
    }
    const cue = blueGainCue(s, previous);
    assert(cue);
    player.playCue(cue, null);
    previous = blueTotal(s);
  }
  const reward = payoutCue(s, spin);
  assert(reward === "bell");
  player.playCue(reward, null);
  assert.deepEqual(hits, [
    "skillUp",
    "reelStop",
    "skillUp",
    "reelStop",
    "skillUp",
    "reelStop",
    "skillUp",
    "bell",
  ]);
  assert.deepEqual(stopped, [
    [1, 0.025],
    [3, 0.025],
    [5, 0.025],
  ]);
});
