import test from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { symbolNames, symbolSource } from "../src/symbols.ts";

await test("全図柄を解決し、BARはロゴ入りPNG、リプレイはSVGを使う", async () => {
  const paths = symbolNames.map((_, id) => symbolSource(id));
  assert.equal(new Set(paths).size, 10);
  assert.deepEqual(symbolNames.slice(8), ["ギターピック", "スネア"]);
  assert.deepEqual(paths.slice(7), [
    "./assets/reels/bloom.png",
    "./assets/reels/pick.svg",
    "./assets/reels/snare.svg",
  ]);
  const art = await readdir(
    new URL("../public/assets/reels/", import.meta.url),
  );
  const shipped = art
    .filter((file) => !file.startsWith("."))
    .map((file) => "./assets/reels/" + file);
  assert.deepEqual(shipped.sort(), [...paths].sort());
  assert.deepEqual(paths.slice(5, 7), [
    "./assets/reels/bar.png",
    "./assets/reels/replay.svg",
  ]);
  for (const path of paths) {
    const file = await readFile(new URL("../public/" + path, import.meta.url));
    assert.ok(file.length);
    if (path.endsWith(".svg")) assert.doesNotMatch(file.toString(), /<text\b/i);
  }
});

await test("赤7・青7は同じ大きさ、セッション柄も同じ高さの横長の透過素材でリールに収める", async () => {
  const shapes = [];
  for (const id of [0, 3, 7]) {
    const url = new URL("../public/" + symbolSource(id), import.meta.url);
    const png = await readFile(url);
    assert.equal(png.toString("ascii", 12, 16), "IHDR");
    const width = png.readUInt32BE(16);
    const height = png.readUInt32BE(20);
    assert.ok(width > height * 1.5);
    assert.equal(png[25], 6, "RGBA");
    assert.equal(png.includes("acTL"), false, "静止画");
    shapes.push([width, height]);
  }
  assert.deepEqual(shapes[0], shapes[1]);
  assert.equal(shapes[0][1], shapes[2][1]);
});
