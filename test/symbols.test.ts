import test from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { barLabel, symbolNames, symbolSource } from "../src/symbols.ts";

await test("全図柄を解決し、BARとリプレイは文字を焼き込まないSVGを使う", async () => {
  const paths = symbolNames.map((_, id) => symbolSource(id));
  assert.equal(new Set(paths).size, 10);
  assert.deepEqual(symbolNames.slice(8), ["ギターピック", "スネア"]);
  assert.deepEqual(paths.slice(7), [
    "./assets/reels/bloom.svg",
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
    "./assets/reels/bar.svg",
    "./assets/reels/replay.svg",
  ]);
  for (const [id, path] of paths.entries()) {
    const file = await readFile(new URL("../public/" + path, import.meta.url));
    assert.ok(file.length);
    if (path.endsWith(".svg")) assert.doesNotMatch(file.toString(), /<text\b/i);
    assert.equal(barLabel(id).includes("スロットめるちゃも"), id === 5);
  }
});

await test("赤7・青7とセッション柄は同じ横長の透過素材でリールに収める", async () => {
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
  const emblem = await readFile(
    new URL("../public/" + symbolSource(7), import.meta.url),
    "utf8",
  );
  const [width, height] = shapes[0];
  assert.ok(emblem.includes(`width="${width}" height="${height}"`));
  assert.ok(emblem.includes(`viewBox="0 0 ${width} ${height}"`));
});

await test("セッション柄は塗りのないピンクの線画で、光の周期はリールに任せる", async () => {
  const svg = await readFile(
    new URL("../public/" + symbolSource(7), import.meta.url),
    "utf8",
  );
  assert.match(svg, /<svg\b[^>]*\bfill="none"/);
  assert.doesNotMatch(
    svg,
    /\bfill=(?!"none")|\bstyle=|<(?:image|style|animate|set|script)\b/i,
  );
  for (const instrument of ["guitar", "snare", "sticks"])
    assert.ok(svg.includes(`id="${instrument}"`));
  const colors = [...svg.matchAll(/stroke="#([a-f0-9]{6})"/gi)];
  assert.ok(colors.length >= 3);
  for (const [stroke, hex] of colors) {
    const rgb = Number.parseInt(hex, 16);
    const red = rgb >> 16,
      green = (rgb >> 8) & 255,
      blue = rgb & 255;
    assert.ok(red > blue && blue > green, stroke);
  }
});
