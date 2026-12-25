import assert from "node:assert/strict";
import { test } from "node:test";
import { initial, start } from "../src/engine/game.ts";
import type { Spin } from "../src/engine/types.ts";
import { reelWait, waitTimer } from "../src/reel-wait.ts";

function spin() {
  const s = initial();
  assert(start(s, "miss", () => 0.99));
  assert(s.spin);
  return s.spin;
}

await test("前のゲームの回転開始から4.1秒たつまでレバーを預かり、時間が来たらゲームを始める", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let now = 0;
  const pass = (ms: number) => {
    now += ms;
    t.mock.timers.tick(ms);
  };
  const games: Spin[] = [];
  const wait = waitTimer(() => now);
  const begin = () => {
    const game = spin();
    games.push(game);
    wait.turn(game);
  };
  // Whether the lever had to wait.
  const lever = () => {
    const held = wait.hold(reelWait, begin);
    assert.equal(wait.holding, held);
    if (!held) begin();
    return held;
  };

  assert.equal(lever(), false);
  // Later paints of the same game do not move its start.
  pass(1000);
  wait.turn(games[0]);
  wait.turn(null);
  assert.equal(lever(), true);
  pass(3099);
  assert.equal(games.length, 1);
  pass(1);
  assert.equal(games.length, 2);
  assert.equal(wait.holding, false);

  // The next wait runs from the late start, not from the early lever.
  pass(100);
  assert.equal(lever(), true);
  pass(3999);
  assert.equal(games.length, 2);
  pass(1);
  assert.equal(games.length, 3);

  pass(4100);
  assert.equal(lever(), false);
  assert.equal(games.length, 4);
});

await test("カットと短縮の長さに従い、取り消したレバーは後からゲームを始めない", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let now = 0;
  const wait = waitTimer(() => now);
  const never = () => assert.fail("取り消したウェイトが明けた");
  wait.turn(spin());
  now = 200;
  assert.equal(wait.hold(0, never), false);
  assert.equal(wait.holding, false);
  let begun = false;
  wait.hold(1000, () => (begun = true));
  t.mock.timers.tick(799);
  assert.equal(begun, false);
  t.mock.timers.tick(1);
  assert.equal(begun, true);
  wait.hold(reelWait, never);
  wait.cancel();
  assert.equal(wait.holding, false);
  t.mock.timers.tick(reelWait);
});
