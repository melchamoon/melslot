import assert from "node:assert/strict";
import test from "node:test";
import { initial, start, stop, maxBet } from "../src/engine/game.ts";
import { key, restore } from "../src/storage.ts";
import { snapshot } from "./support.ts";
import {
  beforeSettlement,
  holdScene,
  displayedScene,
} from "../src/scene-view.ts";
import { chapterIndex } from "../src/story.ts";
import type { Flag, GameState } from "../src/engine/types.ts";

function finish(s: GameState, flag: Flag) {
  assert(start(s, flag, () => 0.94));
  assert(stop(s, 0));
  assert(stop(s, 1));
  const before = beforeSettlement(s);
  assert(stop(s, 2));
  holdScene(s, before);
}
function reload(s: GameState) {
  const saved = restore({
    getItem(k) {
      return k === key ? JSON.stringify(snapshot(s)) : null;
    },
  });
  assert(saved);
  return saved.s;
}

await test("第3停止の集計と表示を分ける。再描画と再読込で解禁数や履歴を二重に引かない", () => {
  for (const flag of ["cz", "blue", "bonus", "at", "legend"] as const) {
    const s = initial();
    s.movies = { session: 3, bonus: 1, live: 4, legend: 2, blue: 2 };
    const earlier = structuredClone(s.movies);
    finish(s, flag);
    assert(s.verdict?.won);
    const clip = s.verdict.clip;
    assert.equal(s.movies[clip], (earlier[clip] ?? 0) + 1);
    assert(s.history.length > 0);
    assert(maxBet(s));
    const stored = structuredClone(s);
    for (const state of [s, reload(s)]) {
      const view = displayedScene(state);
      assert.equal(view.mode, "normal");
      assert.equal(view.at + view.cz + view.hits + view.top + view.legends, 0);
      assert.equal(view.live, null);
      assert.equal(view.meters[1]?.games, 0);
      assert.equal(view.history.length, 0);
      assert.equal(view.games, 1);
      assert.equal(view.coins, stored.coins);
      assert.equal(chapterIndex(view), 0);
      assert.equal(view.lastClip, "");
      assert.deepEqual(view.movies, earlier);
      assert.deepEqual(displayedScene(view).movies, earlier);
      assert.deepEqual(state.movies, stored.movies);
      assert.equal(state.meters[1]?.games, 1);
    }
    assert.deepEqual(s, stored);
  }
});
await test("読込時に壊れた旧画面を捨てても、当選と支払いと当該ゲームを守る", () => {
  const s = initial();
  finish(s, "blue");
  assert(s.scene?.readout);
  s.scene.readout.meter.games = -1;
  const clean = reload(s);
  assert(!clean.scene);
  assert.deepEqual(clean.verdict, s.verdict);
  assert.equal(clean.coins, s.coins);
  assert.equal(clean.hits, 1);
  assert(start(clean, "miss", () => 0.94));
  const restored = reload(clean);
  assert.equal(restored.coins, clean.coins);
  assert.deepEqual(restored.spin, clean.spin);
  assert(!restored.scene);
  assert(!restored.verdict);
});
await test("通常の場所移動には直前のメーターや履歴を複製しない", () => {
  const s = initial();
  s.games = s.since = 9;
  finish(s, "common");
  const restored = reload(s);
  assert(restored.scene);
  assert(!restored.scene.readout);
  assert.equal(displayedScene(restored).since, 9);
  assert.equal(restored.since, 10);
  assert.equal(restored.games, 10);
  assert.equal(displayedScene(restored).meters[1]?.games, 1);
});
