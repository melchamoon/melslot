import assert from "node:assert/strict";
import test from "node:test";
import { diffract } from "../src/light-guide-hologram.ts";

await test("虹の走光は線の向きと両側で分光し、透明な背景に色を足さない", () => {
  function sample(vertical: boolean) {
    const data = new Uint8ClampedArray(11 * 11 * 4);
    for (let i = 0; i < 121; i++) {
      const axis = vertical ? i % 11 : Math.floor(i / 11);
      if (axis >= 4 && axis <= 6) data.fill(255, i * 4, i * 4 + 4);
    }
    Array.from(diffract({ data, width: 11, height: 11 }));
    function pixel(x: number, y: number) {
      const i = (y * 11 + x) * 4;
      return Array.from(data.slice(i, i + 4));
    }
    assert.deepEqual(pixel(3, 3), [0, 0, 0, 0]);
    assert.equal(pixel(4, 4)[3], 255);
    assert.notDeepEqual(pixel(4, 4), pixel(6, 6));
    return pixel(4, 4);
  }
  assert.notDeepEqual(sample(true), sample(false));
});
