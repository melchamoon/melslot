import { decideJudge, openJudge } from "../src/engine/live-judge.ts";
import { malformed, snapshot } from "./support.ts";
import { isFlag } from "../src/engine/rules.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { initial, start, stop, borrow, flags } from "../src/engine/game.ts";
import { openRecord, sealRecord } from "../src/save-codec.ts";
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
    openJudge(s);
    if (s.judge?.step === "ready") assert(decideJudge(s, rng));
    borrow(s);
    const flag = s.judge || s.amount ? "" : queue.shift() || "";
    assert(start(s, flag, rng));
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
    assert.deepEqual(s.finales, t.finales);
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
    { points: 1250 },
    { spin: { ...s.spin, track: undefined } },
    { spin: { ...s.spin, event: undefined } },
    { spin: { ...s.spin, nav: undefined } },
    { bet: true },
    { stLamps: [0, 0, 3, 4] },
    { hold: { left: 2, part: 0 } },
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
    JSON.stringify({ format: "melslot", version: 1, data: { s } }),
    JSON.stringify({ format: "melslot", version: 2, data: { s } }),
    JSON.stringify({ format: "melslot", version: 3, data: { s } }),
  ])
    assert.throws(() => readTransfer(bad));
});

await test("演出の画質を引き継ぎ、指定がないか誤っていれば自動調整にする", () => {
  const saved = snapshot(initial());
  for (const quality of ["auto", "high", "light"] as const)
    assert.equal(
      readTransfer(writeTransfer({ ...saved, quality })).quality,
      quality,
    );
  for (const quality of [undefined, null, "best", true])
    assert.equal(
      readTransfer(malformed({ ...saved, quality })).quality,
      "auto",
    );
});

await test("新しい乱数で暗号化し、改ざん・形式変更・用途変更を拒否する", () => {
  const state = snapshot(initial());
  const raw = writeTransfer(state);
  assert.notEqual(raw, writeTransfer(state));
  assert(!raw.includes('"coins"'));
  assert.deepEqual(JSON.parse(openRecord(raw, "transfer", true)), state);
  const file = JSON.parse(raw);
  const flip = (value: string) =>
    (value[0] === "0" ? "1" : "0") + value.slice(1);
  for (const patch of [
    { nonce: flip(file.nonce) },
    { ciphertext: flip(file.ciphertext) },
    { format: "melslot" },
    { version: 2 },
    { purpose: "save" },
    { data: state },
  ])
    assert.throws(() => readTransfer(JSON.stringify({ ...file, ...patch })));
  assert.throws(() =>
    readTransfer(sealRecord(JSON.stringify(state), "save", true)),
  );
  assert.throws(() => openRecord(raw, "transfer", false));
  const production = sealRecord(JSON.stringify(state), "transfer", false);
  assert.deepEqual(
    JSON.parse(openRecord(production, "transfer", false)),
    state,
  );
});
