import { test } from "node:test";
import assert from "node:assert/strict";
import { initial, start, stop } from "../src/engine/game.ts";
import { sceneryAt } from "../src/normal-atmosphere.ts";
import { locations, screenPlace } from "../src/story.ts";

await test("通常12地点の装飾はその場だけで共有。未知の場所と他ゾーンは何も作らない", () => {
  const seen = new Set<string>();
  for (const place of Object.keys(locations)) {
    const layer = sceneryAt(place);
    assert(layer.length > 0);
    assert(layer.length <= (place === "green-room" ? 18 : 5));
    const names = new Set(layer.map(({ name }) => name));
    for (const name of names) {
      assert(!seen.has(name));
      seen.add(name);
    }
  }
  for (const key of ["", "chance", "cz", "at", "bonus", "constructor"])
    assert.deepEqual(sceneryAt(key), []);
});

await test("ゲームセンターの環境演出はケースの反射と筐体の明かりだけ", () => {
  assert.deepEqual(sceneryAt("arcade"), [
    { name: "prize-glass" },
    { name: "game-screen-glow" },
  ]);
});

await test("楽屋は鏡の15灯を実際の遠近に沿って一巡し、隣り合う光だけが順番に重なる", () => {
  const bulbs = sceneryAt("green-room").filter(
    ({ name }) => name === "mirror-bulb",
  );
  assert.equal(bulbs.length, 15);
  assert.equal(new Set(bulbs.map((b) => [b.x, b.y].join())).size, 15);
  for (const [index, bulb] of bulbs.entries()) {
    const { x, y, delay } = bulb;
    assert(x !== undefined && x >= 164 && x <= 415);
    assert(y !== undefined && y >= 92 && y <= 448);
    assert(delay !== undefined && delay < 0);
    if (!index) continue;
    const previous = bulbs[index - 1];
    assert(Math.hypot(previous.x! - x, previous.y! - y) <= 72);
    assert(Math.abs(delay - previous.delay! - 0.19) < 0.001);
  }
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
