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

await test("赤7と青7は同じ横長の透過PNGでリールに収める", async () => {
  const shapes = [];
  for (const id of [0, 3]) {
    const url = new URL("../public/" + symbolSource(id), import.meta.url);
    const png = await readFile(url);
    assert.equal(png.toString("ascii", 12, 16), "IHDR");
    const width = png.readUInt32BE(16);
    const height = png.readUInt32BE(20);
    assert.ok(width > height * 1.5);
    assert.equal(png[25], 6, "RGBA");
    shapes.push([width, height]);
  }
  assert.deepEqual(shapes[0], shapes[1]);
});
