import assert from "node:assert/strict";
import test from "node:test";
import { startDebug, stopDebug } from "../src/debug/draw.ts";
import { debugPreferences } from "../src/debug/preferences.ts";
import { prepareSky, skyLucks, type SkyLuck } from "../src/debug/sky.ts";
import { initial, start } from "../src/engine/game.ts";
import { skyFloor } from "../src/engine/sky.ts";
import type { Random } from "../src/engine/types.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { dice } from "./support.ts";

function open(skyLuck: SkyLuck | undefined, rng: Random) {
  const s = prepareSky(initial(), rng);
  assert(s);
  return { s, debug: { ...debugPreferences(), skyLuck } };
}
function play({ s, debug }: ReturnType<typeof open>, rng: Random) {
  if (s.coins < 3) s.coins += 500;
  assert(startDebug(s, debug, rng));
  // The whole result is fixed by the lever, also for the saved copy.
  const copy = readTransfer(
    writeTransfer({ s, debug, sound: false, levels: {} }),
  );
  assert.deepEqual(copy.s.amount, s.amount);
  for (const reel of s.spin?.nav ?? [0, 1, 2])
    assert(stopDebug(s, debug, reel));
}

await test("デバッグから、実際に遊んだ記録のまま青7揃いの直後へ移る", () => {
  const own = initial();
  own.coins = 2;
  const s = prepareSky(own, dice(5));
  assert(s);
  assert.equal(own.games, 0);
  assert.equal(s.judge?.step, "seven");
  assert.equal(s.judge?.kind, "blue");
  assert.equal(s.games, 3);
  assert.equal(s.coins, own.coins + s.loan + s.totalOut - s.totalIn);
  assert.doesNotThrow(() =>
    readTransfer(writeTransfer({ s, sound: false, levels: {} })),
  );
  assert(start(s, "miss", dice(1)));
  assert(s.amount?.turn?.load);
});

await test("「復活」と「終了」は打ち上げから始まり、選んだとおりの結果を出す", () => {
  for (const luck of ["back", "end"] as const)
    for (let seed = 0; seed < 40; seed++) {
      const rng = dice(seed);
      const zone = open(luck, rng);
      const before = zone.s.forced;
      play(zone, rng);
      const { amount, amountResult } = zone.s;
      assert(zone.s.forced > before);
      if (luck === "end") {
        assert(amountResult);
        assert(amountResult.value >= skyFloor);
        continue;
      }
      assert.equal(amountResult, null);
      assert.equal(amount?.turn?.returns, true);
      // Only the first lever is arranged. The rest is the ordinary draw.
      for (let games = 0; zone.s.amount; games++) {
        assert(games < 40);
        play(zone, rng);
      }
    }
});

await test("「大量」は、かなり運が良いときの枚数になる", () => {
  const totals = Array.from({ length: 60 }, (_, seed) => {
    const rng = dice(seed);
    const zone = open("big", rng);
    do play(zone, rng);
    while (zone.s.amount);
    return zone.s.amountResult?.value ?? 0;
  });
  const mean = totals.reduce((total, value) => total + value) / totals.length;
  assert(mean > 520, String(mean));
});

await test("上乗せの結果の指定は保存され、知らない値は抽選に戻る", () => {
  for (const luck of Object.keys(skyLucks))
    assert.equal(debugPreferences({ debug: { skyLuck: luck } }).skyLuck, luck);
  const broken = debugPreferences({ debug: { skyLuck: "best" } });
  assert.equal(broken.skyLuck, undefined);
});
