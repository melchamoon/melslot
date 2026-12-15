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
  start(s, "legend");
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
await test("旧セーブからフィナーレ回数と途中のリールを引き継ぐ", () => {
  const store = memory();
  const s = initial();
  start(s, "bell");
  stop(s, 0);
  const { finales: _, ...previous } = s;
  store.setItem(
    key,
    JSON.stringify({
      ...snapshot(s),
      s: {
        ...previous,
        movies: { finale: 2, session: 3 },
        read: 1,
        scores: {},
        mirror: true,
        scrollRate: 2,
      },
    }),
  );
  const restored = restore(store);
  assert(restored);
  assert.equal(restored.s.finales, 2);
  assert.deepEqual(restored.s.spin, s.spin);
  assert.equal(restored.s.coins, s.coins);
  for (const field of ["movies", "read", "scores", "mirror", "scrollRate"])
    assert(!Object.hasOwn(restored.s, field));
});

await test("旧21コマの第2停止からDUAL DRIVEを再抽選・再投入せずに復帰", () => {
  const store = memory();
  const s = initial();
  start(s, "legend", () => 0.9);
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
  assert.equal(saved.verdict?.kind, "legend");
  assert.equal(saved.hits, 1);
  assert.equal(saved.games, 1);
  assert.equal(saved.coins, 497);
});

await test("直行ボーナス廃止前のv2セーブは空のattackを除いて読み込み、回転を続けられる", () => {
  const store = memory();
  const s = initial();
  assert(start(s, "bell", () => 0.98));
  assert(stop(s, s.spin!.nav?.[0] ?? 0));
  persist(store, snapshot(s));
  // Before PUSH was removed every save carried these empty fields.
  const old = JSON.parse(store.getItem(key)!);
  old.s.attack = null;
  old.s.spin.attack = null;
  store.setItem(key, JSON.stringify(old));
  const saved = restore(store);
  assert(saved);
  assert(!saved.recovered);
  assert(!("attack" in saved.s));
  assert(saved.s.spin && !("attack" in saved.s.spin));
  assert.deepEqual(saved.s.spin, s.spin);
  for (const i of saved.s.spin.nav ?? [0, 1, 2])
    if (!saved.s.spin?.stopped.includes(i)) assert(stop(saved.s, i));
  assert.equal(saved.s.games, 1);
});
