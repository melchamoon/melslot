import { waitLeft } from "../src/controls.ts";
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
  const action = () =>
    buttonAction(s, { auto: false, waiting: false, movie: false });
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
await test("PUSHの途中は貸出と追加BETを許可しない", () => {
  const s = initial();
  s.coins = 3;
  start(s, "blue", () => 0.9);
  while (s.spin) stop(s, nextReel(s.spin)!);
  for (let i = 0; i < 7; i++) {
    assert(!maxBet(s));
    assert(!start(s));
    assert(!broke(s));
    borrow(s);
    assert.equal(s.loan, 0);
    tapNote(s);
  }
  assert(broke(s));
  assert.equal(s.games, 1);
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
await test("時計が巻き戻っても4.1秒を超えるウェイトが残らない", () => {
  assert.equal(waitLeft(20000, false, 20000), 4100);
  assert.equal(waitLeft(20000, false, 22200), 1900);
  assert.equal(waitLeft(20000, false, 24100), 0);
  assert.equal(waitLeft(20000, false, 1200), 0);
  assert.equal(waitLeft(20000, true, 20005), 0);
  assert.equal(waitLeft(undefined, false, 22000), 0);
  assert.equal(waitLeft(NaN, false, 22000), 0);
});
