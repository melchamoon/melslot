import assert from "node:assert/strict";
import test from "node:test";
import { addGames } from "../src/debug/data.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import {
  beforeSettlement,
  displayedScene,
  holdScene,
} from "../src/scene-view.ts";
import { graphLimit, medalDifference } from "../src/engine/medals.ts";
import { openLive } from "../src/engine/results.ts";
import { restoreGameState } from "../src/save-state.ts";

await test("総回転数を加算しても進行中のライブの長さ・天井・メダルを変えない", () => {
  const s = initial();
  s.games = 5;
  s.since = 5;
  openLive(s);
  s.games = 9;
  s.coins += 20;
  const before = structuredClone(s);
  assert(addGames(s, 12));
  assert.deepEqual(s, {
    ...before,
    games: 21,
    live: { ...before.live!, game: 17 },
    graph: [0, 20, 20],
  });
  assert.equal(restoreGameState(structuredClone(s)).games, 21);
  assert(addGames(s, 1_000_000));
  assert.equal(s.graph.length, graphLimit);
  assert(s.graph.every((value) => value === medalDifference(s)));
});

await test("総回転数への不正な加算では保存内容を変えない", () => {
  const s = initial();
  assert(!addGames(s, Number.MAX_SAFE_INTEGER));
  s.games = 37;
  const before = structuredClone(s);
  for (const n of [-1, 0, 0.25, NaN, Infinity, Number.MAX_SAFE_INTEGER]) {
    assert(!addGames(s, n));
    assert.deepEqual(s, before);
  }
});

await test("告知待ちの総回転数追加でも当選履歴は次のレバーまで伏せる", () => {
  const s = initial();
  s.games = 250;
  s.history.push({ g: 200, label: "セッション開始！", diff: -50 });
  assert(start(s, "legend", () => 0.98));
  const before = beforeSettlement(s);
  for (const reel of [0, 1, 2]) assert(stop(s, reel));
  holdScene(s, before);
  assert.equal(s.history[0].label, "DUAL DRIVE！");
  assert(addGames(s, 50));
  const saved = restoreGameState(structuredClone(s));
  assert.deepEqual(
    displayedScene(saved).history.map((item) => item.g),
    [200],
  );
  assert.equal(saved.history[0].g, 301);
});
