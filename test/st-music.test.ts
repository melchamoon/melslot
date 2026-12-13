import assert from "node:assert/strict";
import test from "node:test";
import { initial } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { beforeSettlement } from "../src/scene-view.ts";
import { stOpening } from "../src/st-music.ts";
import { musicPlan } from "../src/zone-music.ts";

function live(): GameState {
  return { ...initial(), mode: "rush", phase: "main", left: 50 };
}

await test("突入から5.25秒で最新の選曲を一度だけ開始。停止、続行、設定変更では延長しない", (t) => {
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
  game.setlist = "upper";
  t.mock.timers.tick(249);
  assert.deepEqual(tracks, []);
  t.mock.timers.tick(1);
  assert.deepEqual(tracks, ["upper"]);
  assert.equal(intro.waiting(game, true), false);
  t.mock.timers.tick(7000);
  assert.deepEqual(tracks, ["upper"]);
});

await test("高速で次の区間に入ったら古い予約を破棄し、新しいSTの突入音を待つ", (t) => {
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
  assert.deepEqual(tracks, ["live"]);
});

await test("BET中の旧画面を維持。実際の遷移、消音、音楽室、復元、別タブ置換で予約を消す", (t) => {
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
    ["rush", true],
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
