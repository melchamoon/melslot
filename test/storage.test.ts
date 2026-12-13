import { snapshot } from "./support.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { initial, start, stop } from "../src/engine/game.ts";
import { key, persist, restore } from "../src/storage.ts";
function memory() {
  const records = new Map<string, string>();
  return {
    getItem: (k: string) => records.get(k) ?? null,
    setItem: (k: string, v: string) => {
      records.set(k, v);
    },
  };
}
await test("壊れた保存データから同じ途中状態に復旧", () => {
  const store = memory(),
    s = initial();
  start(s, "premium");
  stop(s, 2);
  persist(store, {
    ...snapshot(s),
    sound: false,
    levels: { music: 0 },
  });
  for (const raw of [
    "{",
    "{}",
    JSON.stringify({ s: { ...s, coins: -1 } }),
    JSON.stringify({ s: { ...s, spin: { stopped: [3] } } }),
  ]) {
    store.setItem(key, raw);
    const saved = restore(store);
    assert(saved);
    assert(saved.recovered);
    assert.equal(saved.levels.music, 0);
    assert.equal(saved.sound, false);
    assert.deepEqual(saved.s.spin, s.spin);
    assert.equal(saved.s.coins, 497);
  }
});
await test("初期版の遊技記録と設定を引き継ぐ", () => {
  const store = memory();
  assert.equal(restore(store), null);
  store.setItem(
    key,
    JSON.stringify({
      s: {
        mode: "bonus",
        left: 10,
        games: 456,
        coins: 123,
        started: Date.now(),
      },
      fast: true,
    }),
  );
  const result = restore(store);
  assert(result);
  assert.equal(result.s.games, 456);
  assert.equal(result.s.coins, 123);
  assert.equal(result.s.resume, 50);
  assert.equal(result.s.subtitles, "on");
  assert(!("fast" in result));
  assert(!("started" in result.s));
  persist(store, result);
  assert.doesNotMatch(store.getItem(key)!, /"(fast|started)":/);
});
await test("演出図鑑は第三停止でのみ解禁し、直撃時の中間演出を含めない", () => {
  const store = memory(),
    s = initial();
  start(s, "blue");
  stop(s, 0);
  stop(s, 1);
  assert.deepEqual(s.movies, {});
  stop(s, 2);
  assert.deepEqual(s.movies, { blue: 1 });
  persist(store, snapshot(s));
  assert.deepEqual(restore(store)?.s.movies, { blue: 1 });
  store.setItem(key, JSON.stringify({ s: { ...s, movies: undefined } }));
  assert.deepEqual(restore(store)?.s.movies, { blue: 1 });
});

await test("旧21コマの第2停止から赤7のダブルを再抽選・再投入せずに復帰", () => {
  const store = memory();
  const s = initial();
  start(s, "double", () => 0.9);
  stop(s, 2);
  stop(s, 0);
  const old = { ...snapshot(s) };
  Reflect.deleteProperty(s, "lastRole");
  s.positions = [6, 20, 4];
  s.centers = [0, 5, 0];
  s.spin!.centers = [0, 0, 0];
  store.setItem(key, JSON.stringify(old));
  const saved = restore(store)!.s;
  assert.deepEqual(saved.spin?.stopped, [2, 0]);
  assert.equal(saved.coins, 497);
  assert.equal(saved.games, 0);
  assert.equal(stop(saved, 0), false);
  stop(saved, 1);
  assert.notDeepEqual(saved.positions, [7, 7, 7]);
  assert.equal(saved.pendingReveal, "double");
  assert.equal(saved.hits, 1);
  assert.equal(saved.games, 1);
  assert.equal(saved.coins, 497);
});
