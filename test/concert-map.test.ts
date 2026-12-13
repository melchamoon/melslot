import assert from "node:assert/strict";
import { test } from "node:test";
import {
  concertOrder,
  faceShade,
  maps,
  type ConcertMap,
  type ConcertShot,
} from "../src/concert-map.ts";

await test("ドラム・ギターとも通常は担当→ソロ→合奏、アンコールでは2人を交互に映す", () => {
  assert.deepEqual(concertOrder("drum", false), [
    "stage-red",
    "rush-drum",
    "rush-band",
  ]);
  assert.deepEqual(concertOrder("guitar", false), [
    "stage-blue",
    "rush-guitar",
    "rush-band",
  ]);
  assert.deepEqual(concertOrder("drum", true), ["drum", "guitar", "duet"]);
  assert.deepEqual(concertOrder("guitar", true), ["guitar", "drum", "duet"]);
});

await test("8カットの顔は照明から外れ、合奏だけ2人分の顔と両方の楽器の反射を使う", () => {
  const names = new Set<ConcertShot>();
  for (const track of ["drum", "guitar"] as const) {
    for (const encore of [true, false]) {
      for (const [i, name] of concertOrder(track, encore).entries()) {
        names.add(name);
        const map: ConcertMap = maps[name];
        const count = i === 2 ? 2 : 1;
        assert.equal(map.faces.length, count, name);
        assert.equal([map.brass, map.frets].filter(Boolean).length, count);
        const shade = faceShade(name);
        assert.equal(shade.match(/radial-gradient/g)?.length, count);
        assert.equal(shade.match(/transparent 86%/g)?.length, count);
        for (const [x, y, rx, ry] of map.faces) {
          assert(x > rx && x + rx < 1152);
          assert(y > ry && y + ry < 648);
          assert(rx >= 80 && ry >= 90);
          for (const [lx, ly] of map.lamps)
            assert(Math.hypot((lx - x) / rx, (ly - y) / ry) > 1.48, name);
        }
      }
    }
  }
  assert.equal(names.size, 8);
});
