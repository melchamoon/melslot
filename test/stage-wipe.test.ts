import assert from "node:assert/strict";
import test from "node:test";
import { wipeFor } from "../src/stage-wipe.ts";
import { locations, screenPlace } from "../src/story.ts";
import { initial, start, stop } from "../src/engine/game.ts";

await test("通常の12地点とドラム・ギターの導入に別々の動きを割り当てる", () => {
  const venues = Object.keys(locations).map((place) => {
    const special = place === "training-room" || place === "night-park";
    return wipeFor(special ? place : "place", place);
  });
  const motions = [...venues, wipeFor("practice"), wipeFor("next")];
  assert(motions.every(Boolean));
  assert.equal(new Set(motions).size, 14);
  assert.equal(wipeFor("practice", "training-room"), "sticks");
  assert.equal(wipeFor("next", "night-park"), "strings");
});

await test("特訓場には窓からの明るい転換を使う。鏡や幕の演出には戻らない", () => {
  assert.equal(wipeFor("training-room", "training-room"), "window");
});

await test("めるの部屋は扉を開かず、ほかの日常と同じ柔らかな転換でつなぐ", () => {
  assert.equal(wipeFor("place", "duo"), "bedroom");
});

await test("確定・復帰・ムービーの橋渡しには通常の装飾を持ち込まない", () => {
  for (const kind of ["", "film", "end", "return", undefined])
    for (const location of Object.keys(locations))
      assert.equal(wipeFor(kind, location), undefined);
  for (const other of ["", "constructor", "__proto__", "cz", "at", "bonus"])
    assert.equal(wipeFor("place", other), undefined);
});

await test("通常時の12地点は場所名だけを出す", () => {
  assert.deepEqual(locations, {
    "night-park": "夜の公園",
    "training-room": "秘密の特訓場",
    night: "放課後",
    arcade: "ゲームセンター",
    duo: "めるの部屋",
    walk: "帰り道",
    diner: "ファミレス",
    instruments: "楽器屋",
    records: "レコードショップ",
    store: "コンビニ前",
    river: "河川敷",
    outing: "休日のおでかけ",
  });
});

await test("ハズレ・ベル・リプレイで場所の入り方を変えない", () => {
  for (const role of ["miss", "bell", "replay"] as const) {
    const s = {
      ...initial({ place: "arcade", remaining: 40, pending: false }),
      since: 18,
      games: 18,
    };
    const visible = () => wipeFor("place", screenPlace(s));
    assert(start(s, role, () => 0.98));
    assert.equal(visible(), "arcade");
    for (const reel of [2, 0, 1]) {
      assert(stop(s, reel));
      assert.equal(visible(), "arcade");
    }
  }
});
