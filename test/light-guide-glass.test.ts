import assert from "node:assert/strict";
import test from "node:test";
import { cutGlass } from "../src/light-guide-glass.ts";

await test("導光板の溝は両側で明暗が反転し、裏面の反射だけが右下に薄く残る", () => {
  const width = 12;
  const depth = new Uint8ClampedArray(width * 8 * 4);
  const at = (x: number, y: number) => (y * width + x) * 4;
  depth[at(4, 3) + 3] = 255;
  const pixels = new Uint8ClampedArray(depth.length);
  cutGlass(depth, width, pixels);
  const alpha = (x: number, y: number) => pixels[at(x, y) + 3];
  assert.ok(pixels[at(3, 2)] < 64);
  assert.ok(pixels[at(5, 4)] > 192);
  assert.ok(alpha(7, 5) > 0);
  assert.ok(alpha(7, 5) < Math.min(alpha(3, 2), alpha(5, 4)));
  assert.equal(alpha(7, 4), 0);
  assert.equal(alpha(0, 0), 0);
});

await test("彫刻の粒は位置ごとに異なり、再描画でも同じ場所に残る", () => {
  const depth = new Uint8ClampedArray(32 * 32 * 4).fill(255);
  const render = () => {
    const pixels = new Uint8ClampedArray(depth.length);
    cutGlass(depth, 32, pixels);
    return pixels;
  };
  const first = render();
  assert.deepEqual(render(), first);
  assert.ok(new Set(first.filter((_, i) => i % 4 === 3)).size > 100);
});
