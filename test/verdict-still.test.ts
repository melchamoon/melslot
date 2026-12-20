import assert from "node:assert/strict";
import { test } from "node:test";
import { storyStill } from "../src/verdict-still.ts";

await test("STの結果絵をページから解決し、別階層のCSSに渡しても変えない", () => {
  const base = "https://example.test/games/slot/";
  for (const story of [1, 2, 3, 4, 5, 6, 7, 8, 9] as const) {
    for (const page of [base, base + "index.html?play=1#ready"]) {
      const value = storyStill(story, page);
      const expected = base + "assets/st-move-" + story + ".jpg";
      assert.equal(value, 'url("' + expected + '")');
      const css = base + "assets/index-hashed.css";
      assert.equal(new URL(value.slice(5, -2), css).href, expected);
    }
  }
});

await test("単体HTMLが展開したST画像のBlob URLをそのまま使う", () => {
  const file = "assets/st-move-1.jpg";
  const url = URL.createObjectURL(new Blob(["standalone"]));
  const old = globalThis.melslotFiles;
  try {
    globalThis.melslotFiles = { [file]: url };
    assert.equal(
      storyStill(1, "file:///games/melslot.html"),
      'url("' + url + '")',
    );
  } finally {
    globalThis.melslotFiles = old;
    URL.revokeObjectURL(url);
  }
});
