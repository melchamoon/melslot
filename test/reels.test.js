import { test } from "node:test";
import assert from "node:assert/strict";
import { strips, period } from "../reels.js";
import { initial, start, stop } from "../game.js";
test("21コマの全リールに全図柄がある", () => {
  for (const strip of strips) {
    assert.equal(strip.length, 21);
    assert.equal(new Set(strip).size, 8);
  }
});
test("ハズレを同時押ししても成立役なし、当選時は引き込み", () => {
  for (let frame = 0; frame < 21; frame++) {
    const s = initial();
    for (const role of ["miss", "bell", "strong", "replay"]) {
      start(s, role, () => 0.9);
      for (const i of [1, 0, 2]) stop(s, i, (frame * period) / 21);
      assert.deepEqual(
        s.centers,
        s.positions.map((pos, i) => strips[i][pos]),
      );
      if (role === "miss") {
        assert(new Set(s.centers).size > 1);
        assert.notDeepEqual(s.centers, [5, 2, 5]);
      } else if (role === "strong") assert.deepEqual(s.centers, [5, 2, 5]);
      else assert(s.centers.every((n) => n === s.centers[0]));
    }
  }
});
