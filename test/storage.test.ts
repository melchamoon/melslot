import { snapshot } from "./support.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { initial, start, stop } from "../src/engine/game.ts";
import { sealRecord } from "../src/save-codec.ts";
import { key, persist, restore, tabSave } from "../src/storage.ts";
function memory() {
  const records = new Map<string, string>();
  return {
    getItem: (k: string) => records.get(k) ?? null,
    setItem: (k: string, v: string) => {
      records.set(k, v);
    },
  };
}
await test("タブは読み込んだ主記録と保存成功だけを同期済みとして扱う", () => {
  const store = memory();
  let writable = true;
  const tab = tabSave(() => ({
    getItem: store.getItem,
    setItem: (k, v) => {
      if (!writable) throw Error("write blocked");
      store.setItem(k, v);
    },
  }));
  const s = initial();
  persist(store, snapshot(s));
  assert(tab.load());
  writable = false;
  assert.throws(() => tab.save({ ...snapshot(s), sound: false }));
  assert.equal(tab.load(true), null);
  store.setItem(key, "{");
  assert.equal(tab.load(true), null);
  assert(tab.load()?.recovered);
  persist(store, { ...snapshot(s), sound: false });
  assert.equal(tab.load(true)?.sound, false);
  writable = true;
  tab.save(snapshot(s));
  assert.equal(tab.load(true), null);
});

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
  const encrypted = JSON.parse(store.getItem(key)!);
  const tampered = {
    ...encrypted,
    ciphertext:
      (encrypted.ciphertext[0] === "0" ? "1" : "0") +
      encrypted.ciphertext.slice(1),
  };
  for (const raw of [
    JSON.stringify(tampered),
    "{",
    "{}",
    JSON.stringify({ s: { ...s, coins: -1 } }),
    sealRecord(
      JSON.stringify({ s: { ...s, spin: { stopped: [3] } } }),
      "save",
      true,
    ),
    sealRecord(
      JSON.stringify({ s: { ...s, positions: [6, 20, 10] } }),
      "save",
      true,
    ),
    sealRecord(
      JSON.stringify({ s: { ...s, positions: undefined } }),
      "save",
      true,
    ),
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

await test("日常状態のない主記録は補完せず、現行の予備記録だけを復元する", () => {
  const store = memory();
  const s = initial();
  persist(store, snapshot(s));
  const raw = sealRecord(
    JSON.stringify({ s: { ...s, daily: undefined } }),
    "save",
    true,
  );
  store.setItem(key, raw);
  const saved = restore(store);
  assert(saved?.recovered);
  assert.deepEqual(saved.s, s);
  assert.equal(store.getItem(key), raw);
  store.setItem(key + ".backup", raw);
  assert.throws(() => restore(store), /invalid daily stage/);
});

await test("旧保存先の記録も新保存先の平文も復元しない", () => {
  const store = memory();
  const old = JSON.stringify(snapshot(initial()));
  store.setItem("melslot.v2", old);
  store.setItem("melslot.v2.backup", old);
  assert.equal(restore(store), null);
  store.setItem(key, old);
  store.setItem(key + ".backup", old);
  assert.throws(() => restore(store));
});
