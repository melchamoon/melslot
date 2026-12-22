import { test } from "node:test";
import assert from "node:assert/strict";
import { initial, start, stop } from "../src/engine/game.ts";
import { sceneryAt } from "../src/normal-atmosphere.ts";
import { locations, screenPlace } from "../src/story.ts";

await test("通常12地点の装飾はその場だけで共有。未知の場所と他ゾーンは何も作らない", () => {
  const seen = new Set<string>();
  for (const place of Object.keys(locations)) {
    const layer = sceneryAt(place);
    assert(layer.length <= 5);
    const names = new Set(layer);
    for (const name of names) {
      assert(!seen.has(name));
      seen.add(name);
    }
  }
  for (const key of ["", "chance", "cz", "at", "bonus", "constructor"])
    assert.deepEqual(sceneryAt(key), []);
});

await test("校門・川辺・おでかけは、木や草の上に光を重ねない", () => {
  for (const place of ["night", "river", "outing"])
    assert.deepEqual(sceneryAt(place), []);
});

await test("ゲームセンターの環境演出はケースの反射と筐体の明かりだけ", () => {
  assert.deepEqual(sceneryAt("arcade"), ["prize-glass", "game-screen-glow"]);
});

await test("めるの部屋はカーテンと窓明かり、ほこりだけ。筐体の格子や照明は残さない", () => {
  assert.deepEqual(sceneryAt("duo"), [
    "bedroom-curtain",
    "bedroom-light",
    "bedroom-dust",
  ]);
});

await test("特訓場はカーテンと光の粒だけ。楽器は光らせない", () => {
  assert.deepEqual(sceneryAt("training-room"), [
    "room-curtain",
    "window-dust",
    "window-dust-far",
  ]);
});

await test("ハズレ・リプレイ・ベルでは場所の動きが変わらない", () => {
  const original = sceneryAt("arcade");
  for (const role of ["miss", "replay", "bell"] as const) {
    const s = {
      ...initial({ place: "arcade", remaining: 40, pending: false }),
      since: 18,
      games: 18,
    };
    const check = () => assert.deepEqual(sceneryAt(screenPlace(s)), original);
    check();
    assert(start(s, role, () => 0.98));
    check();
    for (const reel of [1, 2, 0]) {
      assert(stop(s, reel));
      check();
    }
  }
});
