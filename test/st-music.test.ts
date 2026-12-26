import assert from "node:assert/strict";
import test from "node:test";
import { initial, start, stop } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { beforeSettlement } from "../src/scene-view.ts";
import { stOpening } from "../src/st-music.ts";
import { musicPlan } from "../src/zone-music.ts";

function live(): GameState {
  return { ...initial(), mode: "rush", phase: "main", left: 50 };
}

await test("突入から5.25秒でST曲を一度だけ開始。停止や続行では延長しない", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const game = live();
  const tracks: string[] = [];
  const intro = stOpening((s) => tracks.push(musicPlan(s).mode));
  intro.begin(game);
  for (const left of [50, 49, 48, 47, 46]) {
    game.left = left;
    t.mock.timers.tick(1000);
    assert.ok(intro.waiting(game, true));
  }
  t.mock.timers.tick(249);
  assert.deepEqual(tracks, []);
  t.mock.timers.tick(1);
  assert.deepEqual(tracks, ["live"]);
  assert.equal(intro.waiting(game, true), false);
  t.mock.timers.tick(7000);
  assert.deepEqual(tracks, ["live"]);
});

await test("高速でアンコールに入ったら古い予約を破棄し、突入音の後にアンコール曲を開始する", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const game = live();
  const tracks: string[] = [];
  const intro = stOpening((s) => tracks.push(musicPlan(s).mode));
  intro.begin(game);
  t.mock.timers.tick(5000);
  game.phase = "st";
  game.left = 10;
  intro.begin(game);
  t.mock.timers.tick(5249);
  assert.deepEqual(tracks, []);
  t.mock.timers.tick(1);
  assert.deepEqual(tracks, ["encore"]);
});

await test("BET中の旧画面を維持。実際の遷移、消音、復元、別タブ置換で予約を消す", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const intro = stOpening(() => assert.fail("古いST曲が後から始まった"));
  const game = live();
  intro.begin(game);
  game.scene = beforeSettlement(game);
  game.mode = "normal";
  assert.ok(intro.waiting(game, true));
  delete game.scene;
  assert.equal(intro.waiting(game, true), false);
  t.mock.timers.tick(5250);
  game.mode = "rush";
  for (const [next, audible] of [
    [game, false],
    [live(), true],
  ] as const) {
    intro.begin(game);
    assert.equal(intro.waiting(next, audible), false);
    assert.equal(intro.waiting(game, true), false);
    t.mock.timers.tick(5250);
  }
  intro.begin(game);
  intro.cancel();
  t.mock.timers.tick(5250);
});

await test("突入音の余韻中に甘党神拳が始まったらST曲の予約も取り消す", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const game = live();
  const intro = stOpening(() => assert.fail("パロディ中にST曲が始まった"));
  intro.begin(game);
  assert(start(game, "middleCherry"));
  assert.equal(game.parody?.id, "shinken");
  assert.equal(intro.waiting(game, true), false);
  t.mock.timers.tick(5250);
});

await test("チャンス開始レバーから判定・復活までの専用曲を選ぶ", () => {
  const game = live();
  const finish = () => {
    for (const reel of [0, 1, 2]) assert(stop(game, reel));
  };
  assert(start(game, "chance", () => 0.5));
  finish();
  assert(game.hold?.story);
  assert.equal(musicPlan(game).mode, "live");
  const check = () =>
    assert.equal(musicPlan(structuredClone(game)).mode, "stChance");
  while (game.hold) {
    assert(start(game, "miss", () => 0.99));
    check();
    for (const reel of [0, 1, 2]) {
      assert(stop(game, reel));
      check();
    }
  }
  assert(game.rematch);
  game.rematch.right = { floor: "bonus" };
  assert(start(game, "miss", () => 0.99));
  check();
  finish();
  check();
  assert(start(game, "miss", () => 0.99));
  check();
  finish();
  assert(game.verdict?.won);
});
