import type { GameState } from "../src/engine/types.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { strips, period } from "../src/engine/reels.ts";
import { initial, start, stop } from "../src/engine/game.ts";
await test("21コマの全リールに全図柄がある", () => {
  for (const strip of strips) {
    assert.equal(strip.length, 21);
    assert.equal(new Set(strip).size, 8);
  }
});
await test("ハズレを同時押ししても成立役なし、当選時は引き込み", () => {
  for (let frame = 0; frame < 21; frame++) {
    const s = initial();
    for (const role of ["miss", "bell", "strong", "replay"] as const) {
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
await test("ナビ順に違反したリールは中段と右下がりの両ラインでベルを外す", () => {
  const orders = ["012", "021", "102", "120", "201", "210"];
  for (let i = 0; i < 6; i++) {
    for (const sequence of orders)
      for (let pos = 0; pos < 21; pos++) {
        const s: GameState = {
          ...initial(),
          mode: "bonus",
          bonusType: "opening",
          left: 100,
        };
        start(s, "bell", () => (i + 0.5) / 6);
        assert.equal(s.spin!.nav!.join(""), orders[i]);
        for (const index of sequence)
          stop(s, Number(index), ((pos + 0.5) * period) / 21);
        const win = sequence === orders[i];
        assert.equal(s.pay, win ? 15 : 1);
        assert.equal(
          s.centers.every((v) => v === 1),
          win,
        );
        assert.equal(s.meters[1].mistakes, Number(!win));
        if (!win) {
          assert(new Set(s.centers).size > 1);
          assert(
            !s.positions.every((p, j) => strips[j][(p + j + 20) % 21] === 1),
          );
        }
      }
  }
});
