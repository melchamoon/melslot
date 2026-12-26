import assert from "node:assert/strict";
import test from "node:test";
import { startBlueAmount, validAmount } from "../src/engine/bonus-amount.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { skyFloor } from "../src/engine/sky.ts";
import type { GameState, Random } from "../src/engine/types.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { dice, malformed, snapshot } from "./support.ts";

const reload = (s: GameState) => readTransfer(writeTransfer(snapshot(s))).s;

function game() {
  const s = initial();
  s.mode = "bonus";
  s.phase = "main";
  s.bonusType = "blue";
  startBlueAmount(s);
  return s;
}
function turn(s: GameState, role: Parameters<typeof start>[1], rng: Random) {
  assert(start(s, role, rng));
  assert(validAmount(s));
  for (const reel of s.spin?.nav ?? [2, 0, 1]) {
    assert(stop(s, reel));
    assert(!stop(s, reel));
    assert(validAmount(s));
  }
}

await test("1G目から始まり、合計は最後の第3停止で払い出し枚数になる", () => {
  const s = game();
  const rng = dice(23);
  s.points = 100;
  for (let games = 0; s.amount; games++) {
    assert(games < 40);
    assert.equal(s.left, 0);
    turn(s, "miss", rng);
  }
  const { amountResult } = s;
  assert(amountResult);
  assert(amountResult.value >= skyFloor);
  assert.deepEqual(amountResult, { kind: "blue", value: s.left, last: 0 });
  // Nothing else grows until the payout has begun.
  assert.equal(s.points, 100);
  assert.deepEqual(s.boxes, []);
  turn(s, "bell", rng);
  assert.equal(s.points, 105);
  assert.equal(s.amountResult, null);
});

await test("旧版で再復活を引いた途中の保存でも6G目で払い出す", () => {
  const s = game();
  const rng = () => 0;
  for (let i = 0; i < 5; i++) turn(s, "miss", rng);
  assert(start(s, "miss", rng));
  assert(s.amount?.turn);
  assert.equal(s.amount.turn.returns, false);
  s.amount.turn.returns = true;
  const restored = reload(s);
  for (const reel of [0, 1, 2]) assert(stop(restored, reel));
  assert(restored.amountResult);
  assert.equal(restored.amount, null);

  // The old version could also save the total after the third stop.
  for (const reel of [0, 1, 2]) assert(stop(s, reel));
  assert.equal(s.amount.left, 2);
  assert.deepEqual(reload(s).amountResult, restored.amountResult);
});

await test("レバーで決めた結果は、停止の途中で復元しても変わらない", () => {
  for (let seed = 1; seed <= 8; seed++) {
    const rng = dice(seed);
    let own = game();
    for (let games = 0; own.amount; games++) {
      assert(games < 40);
      assert(start(own, "", rng));
      const drawn = structuredClone(own.amount.turn);
      own = reload(own);
      assert.deepEqual(own.amount?.turn, drawn);
      for (const reel of own.spin?.nav ?? [1, 2, 0]) {
        const twin = reload(own);
        assert(stop(own, reel, 0));
        assert(stop(twin, reel, 0));
        assert.deepEqual(twin.amount, own.amount);
        assert.deepEqual(twin.amountResult, own.amountResult);
        own = reload(own);
      }
      if (own.coins < 3) own.coins += 500;
    }
    assert(own.amountResult);
  }
});

await test("SKY BONUSの押し順ベルはナビを出さず、正解の順だけ15枚。外すと1枚", () => {
  for (const [flag, order, pay] of [
    ["common", [2, 0, 1], 15],
    ["bell", [2, 1, 0], 15],
    ["bell", [2, 0, 1], 1],
    ["bell", [0, 1, 2], 1],
    ["blueBell", [2, 1, 0], 15],
  ] as const) {
    const s = game();
    assert(start(s, flag, () => 0.98));
    assert.equal(s.spin?.role, "bell");
    assert.equal(s.spin.nav, null);
    assert.equal(!!s.spin?.common, flag === "common");
    for (const reel of order) assert(stop(s, reel));
    assert.equal(s.pay, pay);
    assert.equal(s.amount?.games, 1);
    assert.equal(s.message, "");
  }
});

await test("SKY BONUSの保存チェックは、枚数・残り・種類の矛盾を拒否する", () => {
  const s = game();
  assert(start(s, "miss", () => 0));
  assert(validAmount(s));
  for (const edit of [{ value: -10 }, { left: 9 }, { turn: null }])
    assert.throws(() => {
      const copy = structuredClone(s);
      Object.assign(copy.amount!, edit);
      reload(copy);
    });
  assert.throws(() => reload({ ...s, left: 100 }));
  assert.throws(() => reload({ ...s, bonusType: "bonus" }));

  const closed = game();
  while (closed.amount) turn(closed, "miss", () => 0.5);
  assert(reload(closed).amountResult);
  for (const edit of [{ value: closed.left + 10 }, { value: skyFloor - 50 }])
    assert.throws(() => {
      const copy = structuredClone(closed);
      Object.assign(copy.amountResult!, edit);
      reload(copy);
    });
});

await test("STAR MINEになる前の保存は、出ていた枚数か最低枚数で払い出しに進む", () => {
  for (const [shown, value] of [
    [0, skyFloor],
    [650, 650],
  ])
    for (const spinning of [false, true]) {
      const s = game();
      if (spinning) assert(start(s, "miss", () => 0));
      const old = { kind: "blue", value: shown, games: 4, gain: 50 };
      const restored = readTransfer(
        malformed({ ...snapshot(s), s: { ...s, amount: old } }),
      ).s;
      assert.equal(restored.amount, null);
      assert.equal(restored.left, value);
      assert.equal(restored.amountResult?.value, spinning ? undefined : value);
      if (!spinning) turn(restored, "bell", dice(1));
      else for (const reel of [0, 1, 2]) assert(stop(restored, reel));
      assert.equal(restored.coins >= 0, true);
      assert.doesNotThrow(() => reload(restored));
    }
});
