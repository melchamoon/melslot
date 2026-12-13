import test from "node:test";
import assert from "node:assert/strict";
import { blueNote, soloFor, tapNote, total } from "../src/engine/attack.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { strips, wrap } from "../src/engine/reels.ts";
await test("青7を1万等分で検算し、7音の平均を385枚にする", () => {
  let sum = 0;
  for (let i = 0; i < 10000; i++) sum += blueNote((i + 0.5) / 10000);
  assert.equal((sum / 10000) * 7, 385);
  const s = initial();
  start(s, "blue", () => 0.9);
  for (const i of [2, 0, 1]) stop(s, i, 77);
  assert.equal(total(s.attack!), 350);
  for (let i = 0; i < 7; i++) assert.equal(tapNote(s), 50);
  assert.equal(tapNote(s), 0);
  assert.equal(s.left, 350);
  assert.equal(s.coins, 497);
  assert.equal(s.games, 1);
});
await test("ダブル・エピソード・カウントダウンの赤7は斜め2本でX字に揃う", () => {
  for (const flag of ["double", "episode", "bonus", "countdown"] as const) {
    const s = initial();
    start(s, flag, () => 0.9);
    for (const i of [2, 0, 1]) stop(s, i, 251);
    const at = (n: number) => s.positions.map((p, i) => strips[i][wrap(p + n)]);
    if (flag === "bonus") {
      assert.deepEqual(at(0), [0, 0, 0]);
      assert.notEqual(at(1)[1], 0);
      assert.notEqual(at(-1)[1], 0);
    } else {
      assert.deepEqual(at(-1), [0, 1, 0]);
      assert.deepEqual(at(0), [7, 0, 7]);
      assert.deepEqual(at(1), [0, 1, 0]);
    }
  }
});
await test("自然発生するカウントダウンと強制時の3種類の枚数", () => {
  const natural = soloFor("double", "", () => 0);
  assert.equal(natural?.kind, "countdown");
  for (const [r, amount] of [
    [0.01, 3000],
    [0.16, 2000],
    [0.8, 1000],
  ] as const) {
    const s = initial();
    start(s, "countdown", () => r);
    for (const i of [1, 0, 2]) stop(s, i, 33);
    assert.equal(s.lastClip, "countdown");
    assert.equal(s.left, amount);
    assert.equal(tapNote(s), amount);
    assert.equal(s.hits, 1);
  }
});
