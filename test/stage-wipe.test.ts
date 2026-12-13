import assert from "node:assert/strict";
import test from "node:test";
import { wipeFor } from "../src/stage-wipe.ts";
import { locations, screenPlace } from "../src/story.ts";
import { initial, start, stop } from "../src/engine/game.ts";

await test("通常の6地点とドラム・ギターの導入に別々の動きを割り当てる", () => {
  const venues = Object.keys(locations).map((place) => {
    const special = place === "green-room" || place === "night-park";
    return wipeFor(special ? place : "place", place);
  });
  const motions = [...venues, wipeFor("practice"), wipeFor("next")];
  assert(motions.every(Boolean));
  assert.equal(new Set(motions).size, 8);
  assert.equal(wipeFor("practice", "green-room"), "sticks");
  assert.equal(wipeFor("next", "night-park"), "strings");
});

await test("確定・復帰・ムービーの橋渡しには通常の装飾を持ち込まない", () => {
  for (const kind of ["", "film", "end", "return", undefined])
    for (const location of Object.keys(locations))
      assert.equal(wipeFor(kind, location), undefined);
  for (const other of ["", "constructor", "__proto__", "cz", "at", "bonus"])
    assert.equal(wipeFor("place", other), undefined);
});

await test("通常時の6地点は場所名だけを出す", () => {
  assert.deepEqual(locations, {
    "night-park": "夜の公園",
    "green-room": "楽屋",
    night: "放課後",
    arcade: "ゲームセンター",
    duo: "ふたりの選曲",
    final: "最終フレーズ",
  });
});

await test("未告知の高確と小役で場所の入り方を変えない", () => {
  for (const role of ["miss", "bell", "replay"] as const) {
    const s = { ...initial(), since: 18, games: 18, boost: 19, secret: true };
    const visible = () => wipeFor("place", screenPlace(s));
    assert(start(s, role, () => 0.98));
    assert.equal(visible(), "rain");
    for (const reel of [2, 0, 1]) {
      assert(stop(s, reel));
      assert.equal(visible(), "rain");
    }
  }
});
