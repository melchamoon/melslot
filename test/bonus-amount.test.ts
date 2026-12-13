import assert from "node:assert/strict";
import test from "node:test";
import {
  startBlueAmount,
  startBlueTurn,
  stopBlueTurn,
  validAmount,
} from "../src/engine/bonus-amount.ts";
import { initial, start } from "../src/engine/game.ts";
import type { GameState, Role, Spin } from "../src/engine/types.ts";

function game() {
  const s = initial();
  s.mode = "bonus";
  s.phase = "main";
  s.bonusType = "blue";
  return s;
}
function roll(role: Role, common = false) {
  const s = initial();
  assert(start(s, "miss", () => 0.99));
  assert(s.spin);
  s.spin.role = role;
  s.spin.common = common;
  s.spin.nav = role === "bell" && !common ? [1, 2, 0] : null;
  return s.spin;
}
function turn(s: GameState, spin: Spin, r = 0) {
  s.spin = spin;
  startBlueTurn(s, spin, () => r);
  for (const i of [0, 1, 2]) {
    spin.stopped.push(i);
    stopBlueTurn(s, spin);
  }
  s.spin = null;
  assert(validAmount(s));
}

await test("青7のレバーと3停止は各1回だけ加算。復帰による再抽選なし", () => {
  let s = game();
  startBlueAmount(s);
  const values = [0, 0.9999, 0.199, 0.811];
  s.spin = roll("miss");
  startBlueTurn(s, s.spin, () => values.shift()!);
  startBlueTurn(s, s.spin, () => assert.fail("duplicate roll"));
  assert.equal(values.length, 0);
  for (const [i, value] of [5, 55, 65, 110].entries()) {
    s = structuredClone(s);
    const spin = s.spin;
    assert(spin);
    if (i) {
      spin.stopped.push([2, 0, 1][i - 1]);
      stopBlueTurn(s, spin);
      stopBlueTurn(s, spin);
    }
    if (i === 3) s.spin = null;
    assert.equal(s.amount?.value, value);
    assert.equal(s.left, 0);
    assert(validAmount(s));
  }
});

await test("300枚に達したゲームは続行し、次のハズレでも4操作すべて加算する", () => {
  const s = game();
  startBlueAmount(s);
  turn(s, roll("miss"), 0.99);
  turn(s, roll("miss"), 0.99);
  assert.equal(s.amount?.value, 400);
  assert(!s.amountResult);
  turn(s, roll("miss"));
  assert(!s.amount);
  assert.equal(s.left, 420);
  assert.deepEqual(s.amountResult, { kind: "blue", value: 420, last: 5 });
});

await test("300枚以上は取りこぼしでも小役の内部成立で延長。ナビベルは誤押しでも終了", () => {
  const s = game();
  startBlueAmount(s);
  turn(s, roll("miss"), 0.99);
  turn(s, roll("bell"), 0.4);
  assert.equal(s.amount?.value, 300);
  const roles = [
    "replay",
    "cherry",
    "melon",
    "strong",
    "chance",
    "middleCherry",
    "bell",
  ] as const;
  s.lastRole = "miss";
  for (const role of roles) turn(s, roll(role, role === "bell"));
  assert.equal(s.amount?.value, 440);
  turn(s, roll("bell"), 0.99);
  assert.equal(s.amount, null);
  assert.equal(s.left, 640);
  assert.deepEqual(s.amountResult, { kind: "blue", value: 640, last: 50 });
});

await test("復元時にはレバー・停止・役と矛盾する加算や確定額を拒否する", () => {
  const s = game();
  startBlueAmount(s);
  const spin = roll("miss");
  s.spin = spin;
  startBlueTurn(s, spin, () => 0.1);
  assert(validAmount(s));
  const a = s.amount;
  assert(a?.kind === "blue");
  a.hits[2] = 55;
  assert(!validAmount(s));
  a.hits[2] = 5;
  a.step = 2;
  assert(!validAmount(s));
  a.step = 1;
  a.done = true;
  assert(!validAmount(s));
  a.done = false;
  s.amountResult = { kind: "blue", value: 320, last: 5 };
  assert(!validAmount(s));
});

await test("本番で強制青の抽選を取り消したときは、賭けだけを保って通常の4回加算に戻る", () => {
  for (const replay of [false, true]) {
    const s = game();
    startBlueAmount(s);
    const a = s.amount;
    assert(a?.kind === "blue");
    a.value = 315;
    assert(!validAmount(s));
    if (replay) s.replay = true;
    else s.bet = true;
    assert(validAmount(s));
    a.done = true;
    assert(!validAmount(s));
    a.done = false;
    a.hits[1] = 20;
    assert(!validAmount(s));
    a.hits[1] = 0;
    a.value = 317;
    assert(!validAmount(s));
    a.value = 315;
    s.bet = s.replay = false;
    turn(s, roll("miss"));
    assert.equal(s.left, 335);
  }
});
