import { decideJudge } from "../src/engine/live-judge.ts";
import { pushAmount } from "../src/engine/bonus-amount.ts";
import { malformed, snapshot } from "./support.ts";
import { isFlag } from "../src/engine/rules.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { initial, start, stop, borrow, flags } from "../src/engine/game.ts";
import { tapNote } from "../src/engine/attack.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
await test("全フラグを含む遊技を途中で引き継いでも抽選と残高が変わらない", () => {
  let s = initial();
  let seed = 789044;
  const rng = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const queue = Object.keys(flags).filter(isFlag);
  for (let n = 0; n < 2500; n++) {
    if (s.attack) while (s.attack) tapNote(s);
    if (s.judge?.step === "ready") assert(decideJudge(s, rng));
    borrow(s);
    const flag = s.judge || s.amount ? "" : queue.shift() || "";
    assert(start(s, flag, rng));
    if (s.amount?.kind === "double") {
      const t = readTransfer(writeTransfer(snapshot(s))).s;
      while (s.amount) assert.equal(pushAmount(s), pushAmount(t));
      assert.equal(s.left, t.left);
      s = t;
      continue;
    }
    const [a, b, c] = s.spin!.nav || [0, 2, 1];
    stop(s, a, 23);
    const t = readTransfer(writeTransfer(snapshot(s))).s;
    for (const index of [b, c]) {
      stop(s, index, 329);
      stop(t, index, 329);
    }
    assert.deepEqual(t.spin, s.spin);
    assert.equal(s.coins, t.coins);
    assert.equal(s.mode, t.mode);
    assert.equal(s.left, t.left);
    assert.deepEqual(s.movies, t.movies);
    s = t;
  }
  assert.equal(s.games, 2500);
  assert.equal(s.coins, 500 + s.loan + s.totalOut - s.totalIn);
});
await test("誤ファイルと破損した抽選値は書き戻さない", () => {
  const s = initial();
  start(s, "cherry", () => 0.9);
  for (const patch of [
    { coins: -1 },
    { bet: true },
    { skills: [0, 0, 3, 4] },
    { hold: { left: 2, prize: "wrong", part: 0 } },
    { cue: { left: 3, prize: "cz", track: "missing" } },
    { spin: { ...s.spin, points: { gain: 10, gifts: {} } } },
    { spin: { ...s.spin, rush: { hold: { part: -2 } } } },
    { spin: { ...s.spin, nav: [1, 1, 2] } },
  ])
    assert.throws(() => readTransfer(malformed({ s: { ...s, ...patch } })));
  for (const bad of [
    "{}",
    JSON.stringify({ s }),
    "x",
    JSON.stringify({ format: "melslot", version: 2, data: { s } }),
  ])
    assert.throws(() => readTransfer(bad));
});
