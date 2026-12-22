import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { pages, presetOf, tileFor, tiles } from "../src/debug/catalog.ts";
import { debugPreferences } from "../src/debug/preferences.ts";
import { highlights } from "../src/debug/scenes.ts";
import { flags } from "../src/engine/rules.ts";

const shown = Object.values(pages)
  .flat()
  .flatMap((section) => [
    ...(section.tiles ?? []),
    ...(section.rows ?? []).flatMap(([, keys]) => keys),
    ...(section.extra ?? []),
  ]);

await test("全フラグと全見どころを、いずれかのタブに一度だけ並べる", () => {
  const expected = [
    ...Object.keys(flags).map((id) => "flag:" + id),
    ...highlights().flatMap(({ scenes }) =>
      scenes.map(({ id }) => "scene:" + id),
    ),
  ];
  assert.equal(shown.length, new Set(shown).size);
  assert.deepEqual(new Set(shown), new Set(expected));
  for (const { key, image } of tiles.values())
    if (image) assert(existsSync("public/" + image + ".jpg"), key);
});

await test("保存した予約から元の見どころを見分け、条件を変えたものはフラグ名で示す", () => {
  for (const tile of tiles.values()) {
    const details = presetOf(tile);
    const saved = debugPreferences({
      debug: {
        force: tile.flag,
        ...(details && { details }),
        ...(tile.scene?.fixed && { fixedStory: true }),
      },
    });
    assert.equal(tileFor(saved)?.key, tile.key);
  }
  const tile = tiles.get("scene:st-unison")!;
  const details = { ...presetOf(tile), left: "7" };
  const saved = debugPreferences({ debug: { force: tile.flag, details } });
  assert.equal(tileFor(saved)?.key, "flag:hold");
  // Right after a press the menu still knows which tile it was.
  assert.equal(tileFor(saved, tile.key)?.key, tile.key);
  assert.equal(tileFor(debugPreferences(), tile.key), undefined);
});
