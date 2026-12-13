import assert from "node:assert/strict";
import { test } from "node:test";
import { storyStill } from "../src/verdict-still.ts";

await test("STの結果絵をページから解決し、別階層のCSSに渡しても変えない", () => {
  const base = "https://example.test/games/slot/";
  for (const story of ["count", "answer", "unison"] as const) {
    for (const page of [base, base + "index.html?play=1#ready"]) {
      const value = storyStill(story, page);
      const expected = base + "assets/st-" + story + ".jpg";
      assert.equal(value, 'url("' + expected + '")');
      const css = base + "assets/index-hashed.css";
      assert.equal(new URL(value.slice(5, -2), css).href, expected);
    }
  }
});

await test("単体HTMLが展開したST画像のBlob URLをそのまま使う", () => {
  const file = "assets/st-count.jpg";
  const url = URL.createObjectURL(new Blob(["standalone"]));
  const old = globalThis.melslotFiles;
  try {
    globalThis.melslotFiles = { [file]: url };
    assert.equal(
      storyStill("count", "file:///games/melslot.html"),
      'url("' + url + '")',
    );
  } finally {
    globalThis.melslotFiles = old;
    URL.revokeObjectURL(url);
  }
});
