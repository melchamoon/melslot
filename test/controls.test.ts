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
import { AutoPlay, autoPause } from "../src/debug/auto.ts";
import { debugPreferences } from "../src/debug/preferences.ts";
import { buttonAction } from "../src/controls.ts";
import { nextReel } from "../src/stop-order.ts";
await test("3枚ちょうどでMAX BET後はレバー分を再投入せず、リプレイも無料", () => {
  const s = initial();
  s.coins = 3;
  const action = () => buttonAction(s, { movie: false });
  assert.equal(action(), "start");
  assert(maxBet(s));
  assert(!maxBet(s));
  assert(!broke(s));
  assert.equal(action(), s.replay ? "replay" : "start");
  borrow(s);
  assert.equal(s.loan, 0);
  assert(start(s, "replay", () => 0.9));
  assert.equal(s.totalIn, 3);
  while (s.spin) stop(s, nextReel(s.spin)!);
  assert(!maxBet(s));
  assert.equal(action(), s.replay ? "replay" : "start");
  assert(start(s, "miss", () => 0.9));
  while (s.spin) stop(s, nextReel(s.spin)!);
  assert.equal(s.totalIn, 3);
  assert.equal(s.coins, 0);
  assert(broke(s));
});
await test("オートの停止条件は指定した当選のみを含む", () => {
  assert(!autoPause("never", "premium"));
  assert(!autoPause("premium", "bonus"));
  assert(autoPause("premium", "legend"));
  assert(autoPause("cz", "session"));
  assert(!autoPause("at", "session"));
  assert(autoPause("at", "live"));
  assert(!autoPause("bonus", "live"));
  assert(autoPause("bonus", "blue"));
  assert(!autoPause("cz", "encore"));
});
await test("オート速度を保存値から復元し、32倍速で操作間隔を短縮する", () => {
  for (const autoSpeed of [1, 2, 4, 8, 16, 32])
    assert.equal(
      debugPreferences({ debug: { autoSpeed } }).autoSpeed,
      autoSpeed,
    );
  for (const autoSpeed of [0, 3, 64, "32", null])
    assert.equal(debugPreferences({ debug: { autoSpeed } }).autoSpeed, 1);
  const auto = new AutoPlay();
  const s = initial();
  const speed = debugPreferences({ debug: { autoSpeed: 32 } }).autoSpeed;
  const pace = { movie: false, recap: false };
  auto.begin(s.games, 10);
  assert.equal(auto.delay(s, speed, pace, 1000), 320 / 32);
  assert(start(s, "miss", () => 0.9));
  assert.equal(auto.delay(s, speed, pace), 180 / 32);
});
await test("停止の直後に次の回転へ移り、演出を優先する", () => {
  const s = initial();
  const action = (movie = false) => buttonAction(s, { movie });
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
  assert(start(s, "at", () => 0.8));
  while (s.spin) stop(s, nextReel(s.spin)!);
  assert.equal(action(), "start");
  assert(start(s, "miss", () => 0.8));
  assert.equal(action(true), "skip");
  assert.equal(action(), "stop");
});

await test("逆回転と発光は通常の動画より優先。消灯後の入力で停止を再開", () => {
  const s = initial();
  assert(start(s, "at", () => 0.98));
  for (const i of [0, 1, 2]) assert(stop(s, i));
  assert(start(s, "miss", () => 0.98));
  assert.equal(buttonAction(s, { movie: false, reveal: true }), "wait");
  assert.equal(buttonAction(s, { movie: true, reveal: true }), "wait");
  assert.equal(buttonAction(s, { movie: false }), "stop");
  assert.equal(buttonAction(s, { movie: true }), "skip");
  assert.deepEqual(s.spin?.stopped, []);
});
