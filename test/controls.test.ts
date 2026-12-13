import test from "node:test";
import assert from "node:assert/strict";
import {
  initial,
  start,
  stop,
  maxBet,
  borrow,
  broke,
} from "../src/engine/game.ts";
import { tapNote } from "../src/engine/attack.ts";
import { autoPause } from "../src/debug/auto.ts";
import { buttonAction, nextReel } from "../src/controls.ts";
await test("3枚ちょうどでMAX BET後はレバー分を再投入せず、リプレイも無料", () => {
  const s = initial();
  s.coins = 3;
  s.manualBet = true;
  const action = () => buttonAction(s, { auto: false, movie: false });
  assert.equal(action(), "bet");
  assert(maxBet(s));
  assert(!maxBet(s));
  assert(!broke(s));
  assert.equal(action(), "lever");
  borrow(s);
  assert.equal(s.loan, 0);
  assert(start(s, "replay", () => 0.9));
  assert.equal(s.totalIn, 3);
  while (s.spin) stop(s, nextReel(s.spin)!);
  assert(!maxBet(s));
  assert.equal(action(), "lever");
  assert(start(s, "miss", () => 0.9));
  while (s.spin) stop(s, nextReel(s.spin)!);
  assert.equal(s.totalIn, 3);
  assert.equal(s.coins, 0);
  assert(broke(s));
});
await test("青7確定の次のレバーまでPUSHを伏せ、受取中の再投入と貸出を防ぐ", () => {
  const s = initial();
  s.coins = 6;
  s.manualBet = true;
  const action = (movie = false) => buttonAction(s, { auto: false, movie });
  assert(start(s, "blue", () => 0.9));
  while (s.spin) stop(s, nextReel(s.spin)!);
  assert.equal(s.verdict?.kind, "blue");
  assert.equal(action(), "bet");
  assert(maxBet(s));
  assert.equal(action(), "lever");
  assert.equal(s.coins, 0);
  assert(start(s, "miss", () => 0.9));
  assert.equal(action(true), "skip");
  for (let i = 0; i < 7; i++) {
    assert.equal(action(), "push");
    assert(!maxBet(s));
    assert(!start(s));
    assert(!broke(s));
    borrow(s);
    assert.equal(s.loan, 0);
    assert.equal(tapNote(s), 50);
  }
  assert.equal(action(), "stop");
  assert(!broke(s));
  assert.equal(s.totalIn, 6);
  assert.equal(s.games, 1);
  while (s.spin) stop(s, nextReel(s.spin)!);
  assert(broke(s));
  assert.equal(action(), "credit");
  assert.equal(s.games, 2);
});
await test("当落の保留中は貸出を先に行い、旧データの未受取PUSHはそのまま再開する", () => {
  const s = initial();
  s.coins = 3;
  assert(start(s, "blue", () => 0.9));
  while (s.spin) stop(s, nextReel(s.spin)!);
  const action = () => buttonAction(s, { auto: false, movie: false });
  assert.equal(action(), "credit");
  borrow(s);
  assert.equal(action(), "start");
  assert.equal(s.verdict?.kind, "blue");
  s.verdict = null;
  assert.equal(action(), "push");
  assert(!maxBet(s));
  assert(!start(s));
  assert.equal(tapNote(s), 50);
});
await test("オートの停止条件は指定した当選のみを含む", () => {
  assert(!autoPause("never", "premium"));
  assert(!autoPause("premium", "bonus"));
  assert(autoPause("premium", "countdown"));
  assert(autoPause("cz", "session"));
  assert(!autoPause("at", "session"));
  assert(autoPause("at", "live"));
  assert(!autoPause("bonus", "live"));
  assert(autoPause("bonus", "blue"));
  assert(!autoPause("cz", "encore"));
});
await test("停止の直後に次の回転へ移り、演出とPUSHを優先する", () => {
  const s = initial();
  const action = (movie = false) => buttonAction(s, { auto: false, movie });
  for (let game = 0; game < 3; game++) {
    assert.equal(action(), "start");
    assert(start(s, "miss", () => 0.8));
    while (s.spin) {
      assert.equal(action(), "stop");
      stop(s, nextReel(s.spin)!);
    }
  }
  assert.equal(s.games, 3);
  assert.equal(s.coins, 491);
  assert(start(s, "blue", () => 0.8));
  while (s.spin) stop(s, nextReel(s.spin)!);
  assert.equal(action(), "start");
  assert(start(s, "miss", () => 0.8));
  assert.equal(action(true), "skip");
  assert.equal(action(), "push");
  assert(stop(s, 2));
  assert.equal(s.attack, null);
  assert.equal(action(), "stop");
});

await test("逆回転と発光は通常の動画より優先。消灯後の入力でPUSH・停止を再開", () => {
  const s = initial();
  const locked = (auto: boolean, movie: boolean) =>
    buttonAction(s, { auto, movie, reveal: true });
  for (const auto of [true, false]) {
    assert.equal(locked(auto, true), "wait");
    assert.equal(locked(auto, false), "wait");
  }
  assert(start(s, "blue", () => 0.98));
  for (const i of [0, 1, 2]) assert(stop(s, i));
  assert(start(s, "miss", () => 0.98));
  assert(s.attack);
  for (const auto of [true, false]) {
    assert.equal(locked(auto, false), "wait");
    assert.equal(buttonAction(s, { auto, movie: false }), "push");
    assert.equal(buttonAction(s, { auto, movie: true }), "skip");
  }
  assert.equal(s.attack.step, 0);
  assert.deepEqual(s.spin?.stopped, []);
});
