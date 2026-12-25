import assert from "node:assert/strict";
import { test } from "node:test";
import { initial, start } from "../src/engine/game.ts";
import { period } from "../src/engine/reels.ts";
import { reelFlashDuration } from "../src/guide-timing.ts";
import { reelWait, scatterStarts, waitTimer } from "../src/reel-wait.ts";
import { reverseMoves } from "../src/reveal-timing.ts";

function spin() {
  const s = initial();
  assert(start(s, "miss", () => 0.99));
  assert(s.spin);
  return s.spin;
}

await test("前のゲームの回転開始から4.1秒たつまでリールを止めておき、時間が来たら回す", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let now = 0;
  const pass = (ms: number) => {
    now += ms;
    t.mock.timers.tick(ms);
  };
  let released = 0;
  const wait = waitTimer(() => now);
  const lever = () => {
    const game = spin();
    wait.hold(reelWait, () => {
      released++;
      wait.turn(game);
    });
    if (!wait.holding) wait.turn(game);
    return game;
  };

  const first = lever();
  assert.equal(wait.holding, false);
  // Later paints of the same game do not move its start.
  pass(1000);
  assert.equal(wait.turn(first), false);
  assert.equal(wait.turn(null), false);
  lever();
  assert.equal(wait.holding, true);
  pass(3099);
  assert.equal(released, 0);
  pass(1);
  assert.equal(released, 1);
  assert.equal(wait.holding, false);

  // The next wait runs from the late start, not from the early lever.
  pass(100);
  lever();
  pass(3999);
  assert.equal(wait.holding, true);
  pass(1);
  assert.equal(released, 2);

  pass(4100);
  lever();
  assert.equal(wait.holding, false);
  assert.equal(released, 2);
});

await test("カットと短縮の長さに従い、取り消した待ちは後から回さない", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let now = 0;
  const wait = waitTimer(() => now);
  const never = () => assert.fail("取り消したウェイトが明けた");
  wait.turn(spin());
  now = 200;
  wait.hold(0, never);
  assert.equal(wait.holding, false);
  let released = false;
  wait.hold(1000, () => (released = true));
  t.mock.timers.tick(799);
  assert.equal(released, false);
  t.mock.timers.tick(1);
  assert.equal(released, true);
  wait.hold(reelWait, never);
  wait.cancel();
  assert.equal(wait.holding, false);
  t.mock.timers.tick(reelWait);
});

await test("図柄を揃えて見せた後の始動は、最初の1本から1周以内にばらける", () => {
  const starts = (...rolls: number[]) => scatterStarts(new Uint16Array(rolls));
  assert.deepEqual(starts(7, 7, 7), [0, 0, 0]);
  assert.deepEqual(starts(2 ** 15, 0, 2 ** 14), [period / 2, 0, period / 4]);
  const widest = Math.max(...starts(0, 2 ** 16 - 1, 9));
  assert(widest < period && widest > period * 0.99);
});

await test("図柄を揃えて見せる逆回転はウェイトより長く、終わった後に待たせない", () => {
  for (const cue of ["chance", "session", "bonus"] as const) {
    const landing = Math.max(
      ...reverseMoves([0, 0, 0], cue).map(({ duration }) => duration),
    );
    assert(landing + reelFlashDuration > reelWait, cue);
  }
});
