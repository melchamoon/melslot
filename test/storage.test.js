import test from "node:test";
import assert from "node:assert/strict";
import { initial, start, stop } from "../src/engine/game.ts";
import { key, persist, restore } from "../src/storage.ts";
function memory() {
  const records = new Map();
  return {
    getItem: (k) => records.get(k) ?? null,
    setItem: (k, v) => records.set(k, v),
  };
}
test("壊れた保存データから同じ途中状態に復旧", () => {
  const store = memory(),
    s = initial();
  start(s, "premium");
  stop(s, 2);
  persist(store, { s, sound: false, fast: true, levels: { music: 0 } });
  for (const raw of [
    "{",
    "{}",
    JSON.stringify({ s: { ...s, coins: -1 } }),
    JSON.stringify({ s: { ...s, spin: { stopped: [3] } } }),
  ]) {
    store.setItem(key, raw);
    const saved = restore(store);
    assert(saved.recovered);
    assert.equal(saved.levels.music, 0);
    assert.equal(saved.sound, false);
    assert.deepEqual(saved.s.spin, s.spin);
    assert.equal(saved.s.coins, 497);
  }
});
test("初期版の遊技記録と設定を引き継ぐ", () => {
  const store = memory();
  assert.equal(restore(store), null);
  store.setItem(
    key,
    JSON.stringify({
      s: { mode: "bonus", left: 10, games: 456, coins: 123 },
      fast: true,
    }),
  );
  const result = restore(store);
  assert.equal(result.s.games, 456);
  assert.equal(result.s.coins, 123);
  assert.equal(result.s.resume, 50);
  assert(result.fast);
});
test("演出図鑑は第三停止でのみ解禁し、直撃時の中間演出を含めない", () => {
  const store = memory(),
    s = initial();
  start(s, "blue");
  stop(s, 0);
  stop(s, 1);
  assert.deepEqual(s.movies, {});
  stop(s, 2);
  assert.deepEqual(s.movies, { blue: 1 });
  persist(store, { s });
  assert.deepEqual(restore(store).s.movies, { blue: 1 });
  delete s.movies;
  persist(store, { s });
  assert.deepEqual(restore(store).s.movies, { blue: 1 });
});
