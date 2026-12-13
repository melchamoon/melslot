import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { barLabel, symbolNames, symbolSource } from "../src/symbols.ts";

await test("全図柄を解決し、BARとリプレイは文字を焼き込まないSVGを使う", async () => {
  const paths = symbolNames.map((_, id) => symbolSource(id));
  assert.equal(new Set(paths).size, 10);
  assert.deepEqual(paths.slice(5, 7), [
    "./assets/reels/bar.svg",
    "./assets/reels/replay.svg",
  ]);
  for (const [id, path] of paths.entries()) {
    const file = await readFile(new URL("../public/" + path, import.meta.url));
    assert.ok(file.length);
    if (path.endsWith(".svg")) assert.doesNotMatch(file.toString(), /<text\b/i);
    assert.equal(barLabel(id).includes("スマスロめるちゃも"), id === 5);
  }
});
