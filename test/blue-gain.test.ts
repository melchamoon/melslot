import assert from "node:assert/strict";
import test from "node:test";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import { decideJudge } from "../src/engine/live-judge.ts";
import { blueGainCue, blueTotal, payoutCue } from "../src/engine/sound-cues.ts";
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

await test("青7は第三停止だけで上乗せ音を鳴らす", () => {
  for (const end of ["bell", "miss"] as const) {
    let s = judged("blue");
    let total = 0;
    function input(
      action: () => boolean,
      accepted: boolean,
      gain = 0,
      cue = "",
    ) {
      const before = blueTotal(s);
      assert.equal(action(), accepted);
      assert.equal(blueGainCue(s, before), cue);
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
    for (const [role, roll, gain, cue] of [
      ["miss", 0.01, 50, "overlayResultSmallB"],
      ["bell", 0.01, 50, "overlayResultSmallB"],
      ["common", 0.01, 50, "overlayResultSmallB"],
      ["replay", 0.75, 100, "overlayResultMediumB"],
      ["chance", 0.4, 200, "overlayResultMediumB"],
      ["strong", 0.9, 300, "overlayResultLargeB"],
      ["replay", 0.01, 50, "overlayResultSmallB"],
      [end, 0.01, 0, ""],
    ] as const) {
      input(() => start(s, role, () => roll), true);
      input(() => start(s, "miss"), false);
      const order = s.spin?.nav ?? [2, 0, 1];
      for (const i of order) {
        const spin = s.spin;
        assert(spin);
        const last = spin.stopped.length === 2;
        input(() => stop(s, i), true, last ? gain : 0, last ? cue : "");
        if (!s.spin && (role === "bell" || role === "common"))
          assert.equal(payoutCue(s, spin), "bell");
        input(() => stop(s, i), false);
      }
      if (s.amount) assert.equal(s.amount.value, total);
    }
    assert.equal(s.amount, null);
    assert.deepEqual(s.amountResult, { kind: "blue", value: 800, last: 0 });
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

await test("SKY BONUSの音は両方の読込を待ち、遅れても同じ第3停止の0.5秒後に結果を鳴らす", async () => {
  for (const cancel of [false, true]) {
    let now = 0;
    const played: [string, number, number][] = [];
    const player = cabinetPlayer<{ duration: number; name: string }, null>(
      async (receive) => {
        receive("overlayResultLargeB", {
          level: 0.13,
          buffer: { duration: 5, name: "result" },
        });
        await Promise.resolve();
        receive("overlayIntroCHalf", {
          level: 0.13,
          buffer: { duration: 2, name: "intro" },
        });
      },
      (_, { buffer }, offset, delay) => {
        played.push([buffer.name, offset, delay]);
        return () => {};
      },
      () => now,
    );
    player.playGainSound("overlayResultLargeB", null);
    assert.deepEqual(played, []);
    if (cancel) player.silenceSamples();
    now = 125;
    await Promise.resolve();
    assert.deepEqual(
      played,
      cancel
        ? []
        : [
            ["intro", 0.125, 0],
            ["result", 0, 0.375],
          ],
    );
  }
});
