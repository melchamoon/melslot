import assert from "node:assert/strict";
import test from "node:test";
import { wipeFor } from "../src/stage-wipe.ts";
import { locations } from "../src/story.ts";
import { sceneStage, nextSceneCut } from "../src/scene-stage.ts";
import { initial, start, stop } from "../src/engine/game.ts";

await test("日常はページめくり、公園・特訓場・楽曲へは専用の動きを使う", () => {
  assert.equal(wipeFor("place"), "page");
  assert.equal(wipeFor("night-park"), "lantern");
  assert.equal(wipeFor("training-room"), "window");
  assert.equal(wipeFor("next"), "strings");
});

await test("練習の開始・確定・復帰・ムービーの橋渡しには通常の装飾を持ち込まない", () => {
  for (const kind of [
    "practice",
    "retry",
    "",
    "film",
    "end",
    "return",
    undefined,
  ])
    assert.equal(wipeFor(kind), undefined);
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
    const old = { ...sceneStage(s), location: "night" } as const;
    const visible = () => wipeFor(nextSceneCut(s, old, false, false));
    assert(start(s, role, () => 0.98));
    assert.equal(visible(), "page");
    for (const reel of [2, 0, 1]) {
      assert(stop(s, reel));
      assert.equal(visible(), "page");
    }
  }
});
