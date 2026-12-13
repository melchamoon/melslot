import test from "node:test";
import assert from "node:assert/strict";
import { borrow, initial, maxBet, start, stop } from "../src/engine/game.ts";
import { land, revealPositions, symbolAt } from "../src/engine/reels.ts";
import { tapNote } from "../src/engine/attack.ts";
import type { Flag, GameState, ReelReveal } from "../src/engine/types.ts";
import { malformed, snapshot } from "./support.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";

const restore = (s: GameState) => readTransfer(writeTransfer(snapshot(s))).s;
function finish(s: GameState) {
  assert(s.spin);
  const spin = s.spin;
  for (const i of spin.nav ?? [2, 0, 1]) {
    if (spin.stopped.includes(i)) continue;
    // Keep the physical stop before settlement for an independent comparison.
    const actual = structuredClone(s);
    land(actual, i);
    assert(stop(s, i));
    assert.deepEqual(s.positions, actual.positions);
    assert.deepEqual(s.centers, actual.centers);
    if (s.spin) assert.equal(s.pendingReveal, null);
  }
  return spin;
}
function play(s: GameState, flag: Flag, rate = 0.99) {
  assert(start(s, flag, () => rate));
  assert.equal(s.pendingReveal, null);
  return finish(s);
}
await test("第3停止を維持し、確定した特典だけを次のレバーへ渡す", () => {
  const cases: [Flag, ReelReveal | null][] = [
    ["miss", null],
    ["bell", null],
    ["replay", null],
    ["common", null],
    ["boost", null],
    ["practice8", null],
    ["chance", null],
    ["strong", null],
    ["cherry", null],
    ["melon", null],
    ["reverse", "session"],
    ["hold", "session"],
    ["middleCherry", "session"],
    ["prelude", "session"],
    ["songGuitar", "session"],
    ["songDrum", "session"],
    ["songDuo", "session"],
    ["cz", "session"],
    ["high", "session"],
    ["extra", "session"],
    ["at", "session"],
    ["top", "session"],
    ["bonus", "red"],
    ["double", "double"],
    ["countdown", "double"],
    ["episode", "double"],
    ["blue", "blue"],
    ["premium", "red"],
  ];
  for (const [flag, expect] of cases) {
    const s = initial();
    play(s, flag);
    assert.equal(s.pendingReveal, expect, flag);
    const saved = restore(s);
    assert.deepEqual(saved.positions, s.positions);
    assert.equal(saved.pendingReveal, expect);
    while (saved.attack) tapNote(saved);
    assert(start(saved, "bell", () => 0.2));
    assert.equal(saved.pendingReveal, null);
    assert.deepEqual(
      saved.positions,
      expect ? revealPositions(expect) : s.positions,
    );
    if (expect === "session") assert.deepEqual(saved.centers, [7, 7, 7]);
    assert.deepEqual(
      saved.centers,
      saved.positions.map((p, i) => symbolAt(i, p)),
    );
    assert.equal(saved.games, 1);
  }
});
await test("8G・16G・初回失敗から再挑戦で楽曲の開始と各CZに1回だけ発展", () => {
  for (const flag of [
    "practice8",
    "practice16",
    "retry16",
    "fail8",
    "fail16",
  ] as const) {
    const s = initial();
    play(s, flag);
    const at: number[] = [];
    for (let g = 1; s.cue && g <= 22; g++) {
      play(s, "miss");
      if (s.pendingReveal) at.push(g);
    }
    const cues = {
      practice8: [8, 11],
      practice16: [16, 19],
      retry16: [8, 19, 22],
      fail8: [8],
      fail16: [16],
    };
    assert.deepEqual(at, cues[flag], flag);
    assert.equal(s.mode, flag.startsWith("fail") ? "normal" : "cz");
  }
});
await test("高確とHOLDは外れる変換も1回限り。通常リプレイやHOLD中の書き換えで再変換しない", () => {
  const s = initial();
  play(s, "boost");
  play(s, "cherry", 0.4);
  assert.equal(s.cue?.prize, "");
  assert.equal(s.pendingReveal, "session");
  play(s, "strong", 0.1);
  assert.equal(s.cue?.prize, "cz");
  assert.equal(s.pendingReveal, null);
  const t = initial();
  t.mode = "rush";
  t.phase = "main";
  t.left = 11;
  play(t, "replay", 0.3);
  assert.equal(t.hold?.prize, "");
  assert.equal(t.pendingReveal, "session");
  play(t, "replay", 0.5);
  assert.equal(t.hold?.left, 1);
  assert.equal(t.pendingReveal, null);
  play(t, "miss");
  assert.equal(t.left, 10);
  assert.equal(t.pendingReveal, null);
});
await test("PUSH、貸し出し、BETで未消費の予約を維持。回転再開で再抽選も再予約もしない", () => {
  const s = initial();
  s.coins = 3;
  play(s, "blue");
  const t = restore(s);
  assert(!start(t, "miss"));
  assert(!maxBet(t));
  assert.equal(t.coins, 0);
  for (let n = 0; n < 7; n++) {
    assert.equal(t.pendingReveal, "blue");
    assert(!start(t, "bell"));
    assert(tapNote(t) >= 50);
  }
  assert(!start(t, "bell"));
  borrow(t);
  assert.equal(t.coins, 500);
  assert.equal(t.loan, 500);
  assert(maxBet(t));
  assert.equal(t.pendingReveal, "blue");
  const u = restore(t);
  let calls = 0;
  assert(
    start(u, "bell", () => {
      calls++;
      return 0.4;
    }),
  );
  const comparison = restore(t);
  comparison.pendingReveal = null;
  let required = 0;
  assert(
    start(comparison, "bell", () => {
      required++;
      return 0.4;
    }),
  );
  assert.equal(calls, required);
  assert.deepEqual(u.spin, comparison.spin);
  assert.equal(u.pendingReveal, null);
  assert.equal(u.coins, 497);
  assert.equal(u.totalIn, 6);
  assert.deepEqual(u.centers, [3, 3, 3]);
  const saved = restore(u);
  assert.deepEqual(saved.spin, u.spin);
  assert.equal(saved.pendingReveal, null);
  assert(!start(saved, "miss"));
  const i = saved.spin!.nav![0];
  assert(stop(saved, i));
  assert(!stop(saved, i));
  const v = restore(saved);
  assert.deepEqual(v.spin?.stopped, [i]);
  assert.equal(v.pendingReveal, null);
  finish(v);
  assert.equal(v.games, 2);
  assert.equal(v.hits, 1);
  assert.equal(v.pay, 15);
  assert.equal(v.coins, 512);
  assert.equal(v.totalIn, 6);
  assert.equal(v.pendingReveal, null);
});
await test("旧セーブの停止途中から予約し、決済済みの7揃いや不正な値は再予約しない", () => {
  const s = initial();
  assert(start(s, "blue"));
  assert(stop(s, 1));
  assert(stop(s, 0));
  Reflect.deleteProperty(s, "pendingReveal");
  const t = readTransfer(malformed(snapshot(s))).s;
  assert.equal(t.pendingReveal, null);
  finish(t);
  assert.equal(t.pendingReveal, "blue");
  const old = {
    ...t,
    positions: [1, 17, 16],
    centers: [3, 3, 3],
    lastRole: "blue",
  };
  for (const pendingReveal of [
    undefined,
    "",
    1,
    {},
    ["blue"],
    "toString",
    "constructor",
  ]) {
    const saved = readTransfer(
      malformed({ s: { ...old, pendingReveal }, sound: true, levels: {} }),
    ).s;
    assert.equal(saved.pendingReveal, null);
    assert.equal(saved.hits, 1);
    assert.equal(saved.games, 1);
    assert.deepEqual(saved.centers, [3, 3, 3]);
  }
  const running = initial();
  assert(start(running, "miss"));
  running.pendingReveal = "red";
  assert.equal(restore(running).pendingReveal, null);
});
