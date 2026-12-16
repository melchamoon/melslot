import assert from "node:assert/strict";
import test from "node:test";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import { decideJudge } from "../src/engine/live-judge.ts";
import { blueGainCue, blueTotal, payoutCue } from "../src/engine/sound-cues.ts";
import type { GameState, JudgeKind } from "../src/engine/types.ts";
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

await test("旧保存の青の4操作を連打しても前の加算音だけを消し、3打音と入賞音・枚数確定音を残す", () => {
  const hits: string[] = [];
  const stopped: [number, number][] = [];
  const player = cabinetPlayer<{ duration: number; name: string }, null>(
    (receive) => {
      for (const name of ["blueGain", "reelStop", "bell", "hotCut"] as const)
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
  const entered = judged("blue");
  assert(start(entered, "miss", () => 0));
  const s: GameState = {
    ...entered,
    spin: null,
    amount: {
      kind: "blue",
      value: 0,
      hits: [0, 0, 0, 0],
      step: 0,
      done: false,
    },
  };
  for (const n of [50, 25]) {
    assert(start(s, "common", () => (n - 1) / 50));
    for (const i of [0, 1, 2]) assert(stop(s, i));
    assert.equal(s.amountResult, null);
  }
  assert.equal(s.amount?.value, 300);
  assert(start(s, "bell", () => 0.5));
  const spin = s.spin;
  assert(spin);
  let previous = 0;
  assert(spin.nav);
  for (const i of [-1, ...spin.nav]) {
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
  assert.equal(s.amountResult?.kind, "blue");
  player.playCue("hotCut", null);
  assert.deepEqual(hits, [
    "blueGain",
    "reelStop",
    "blueGain",
    "reelStop",
    "blueGain",
    "reelStop",
    "blueGain",
    "bell",
    "hotCut",
  ]);
  assert.deepEqual(stopped, [
    [1, 0.025],
    [3, 0.025],
    [5, 0.025],
  ]);
});

await test("復元直後にデコード前の4加算も頭出しを保ち、次レバーや中断後には持ち越さない", async () => {
  for (const event of ["play", "next", "hidden", "stale"]) {
    let clock = 0;
    const starts: [number, number][] = [];
    const player = cabinetPlayer<{ duration: number }, null>(
      async (ready) => {
        await Promise.resolve();
        ready("blueGain", {
          buffer: { duration: 0.313 },
          level: 0.23,
          offset: 0.045,
        });
      },
      (_, sample, offset, delay) => {
        assert.equal(sample.level, 0.23);
        starts.push([offset, Math.round(delay * 1000)]);
        return () => {};
      },
      () => clock,
    );
    for (let press = 0; press < 4; press++) {
      player.playCue("blueGain", null);
      clock += 15;
    }
    if (event === "next") player.stopSample("blueGain");
    if (event === "hidden") player.silenceSamples();
    if (event === "stale") clock = 300;
    await Promise.resolve();
    assert.deepEqual(
      starts,
      event === "play" ? [0, 18, 36, 54].map((ms) => [0.045, ms]) : [],
    );
  }
});
