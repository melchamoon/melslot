import test from "node:test";
import assert from "node:assert/strict";
import { blueNote, soloFor, tapNote, total } from "../src/engine/attack.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { strips, wrap } from "../src/engine/reels.ts";
await test("青7の7音はいずれも50枚以上で、PUSHは賭けとゲーム数を増やさない", () => {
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
await test("ダブル・エピソード・カウントダウンの赤7は次のレバーでX字に揃う", () => {
  for (const flag of ["double", "episode", "bonus", "countdown"] as const) {
    const s = initial();
    start(s, flag, () => 0.9);
    for (const i of [2, 0, 1]) stop(s, i, 251);
    assert.equal(s.pendingReveal, flag === "bonus" ? "red" : "double");
    assert.equal(s.lastRole, "miss");
    while (s.attack) tapNote(s);
    assert(start(s, "bell", () => 0.9));
    assert.equal(s.pendingReveal, null);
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

await test("赤Wの最低枚数と青7の最初の音は判定Gの役を参照する", () => {
  for (const [role, w, blue] of [
    ["miss", 200, 50],
    ["replay", 200, 50],
    ["chance", 250, 70],
    ["cherry", 300, 100],
    ["melon", 300, 100],
    ["strong", 500, 300],
    ["middleCherry", 500, 500],
  ] as const) {
    const rng = () => 0.99;
    assert.equal(soloFor("double", "", rng, role)!.notes[0], w);
    assert.deepEqual(soloFor("blue", "", rng, role, () => "chance")!.notes, [
      blue,
      70,
      70,
      70,
      70,
      70,
      70,
    ]);
  }
});
await test("青7の役別内訳を100等分で検算", () => {
  for (const [role, bins] of [
    ["bell", [75, 25, 0, 0, 0]],
    ["replay", [75, 20, 5, 0, 0]],
    ["chance", [0, 50, 50, 0, 0]],
    ["melon", [0, 0, 100, 0, 0]],
    ["strong", [0, 0, 0, 50, 50]],
    ["middleCherry", [0, 0, 0, 0, 100]],
  ] as const) {
    const notes = Array.from({ length: 100 }, (_, i) =>
      blueNote((i + 0.5) / 100, role),
    );
    assert.deepEqual(
      [50, 70, 100, 300, 500].map((n) => notes.filter((v) => v === n).length),
      bins,
    );
  }
});
