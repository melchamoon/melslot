import assert from "node:assert/strict";
import test from "node:test";
import { startDebug, stopDebug } from "../src/debug/draw.ts";
import {
  debugPreferences,
  type DebugPreferences,
} from "../src/debug/preferences.ts";
import {
  type ClimbLuck,
  climbLucks,
  payNotes,
  prepareStage,
  skyLucks,
  type SkyLuck,
} from "../src/debug/stages.ts";
import { climbGames, climbTop, comebackGames } from "../src/engine/climb.ts";
import { initial, start } from "../src/engine/game.ts";
import { flightOver } from "../src/engine/legend.ts";
import { decideJudge } from "../src/engine/live-judge.ts";
import { skyFloor } from "../src/engine/sky.ts";
import type { GameState, Random } from "../src/engine/types.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { dice } from "./support.ts";

function open(skyLuck: SkyLuck | undefined, rng: Random) {
  const s = prepareStage(initial(), "sky", rng);
  assert(s);
  return { s, debug: { ...debugPreferences(), skyLuck } };
}
function takeOff(climbLuck: ClimbLuck | undefined, rng: Random) {
  const s = prepareStage(initial(), "climb", rng);
  assert(s);
  assert(decideJudge(s));
  return { s, debug: { ...debugPreferences(), climbLuck } };
}
function play(
  {
    s,
    debug,
  }: {
    s: GameState;
    debug: DebugPreferences;
  },
  rng: Random,
) {
  if (s.coins < 3) s.coins += 500;
  assert(startDebug(s, debug, rng));
  // The whole result is fixed by the lever, also for the saved copy.
  const copy = readTransfer(
    writeTransfer({ s, debug, sound: false, levels: {} }),
  );
  assert.deepEqual(copy.s.amount, s.amount);
  assert.deepEqual(copy.s.legend, s.legend);
  for (const reel of s.spin?.nav ?? [0, 1, 2])
    assert(stopDebug(s, debug, reel));
}

await test("デバッグから、実際に遊んだ記録のまま青7揃いの直後へ移る", () => {
  const own = initial();
  own.coins = 2;
  const s = prepareStage(own, "sky", dice(5));
  assert(s);
  assert.equal(own.games, 0);
  assert.equal(s.judge?.step, "seven");
  assert.equal(s.judge?.kind, "blue");
  assert.equal(s.games, 2);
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
      play(zone, rng);
      assert(zone.s.amount?.turn?.load);
      play(zone, rng);
      assert(zone.s.amountResult);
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
  for (const luck of Object.keys(climbLucks))
    assert.equal(
      debugPreferences({ debug: { climbLuck: luck } }).climbLuck,
      luck,
    );
  const broken = debugPreferences({
    debug: { skyLuck: "best", climbLuck: "down" },
  });
  assert.equal(broken.skyLuck, undefined);
  assert.equal(broken.climbLuck, undefined);
});

await test("デバッグから、確定画とLIVE JUDGEを終えたDUAL DRIVEの直前へ移る", () => {
  const own = initial();
  own.coins = 2;
  const s = prepareStage(own, "climb", dice(5));
  assert(s);
  assert.equal(own.games, 0);
  assert.equal(s.judge?.step, "ready");
  assert.equal(s.judge?.drive, true);
  assert.equal(s.games, 2);
  assert.equal(s.left, climbGames);
  assert.equal(s.coins, own.coins + s.loan + s.totalOut - s.totalIn);
  assert.doesNotThrow(() =>
    readTransfer(writeTransfer({ s, sound: false, levels: {} })),
  );
});

await test("「月まで」は毎ゲーム1段ずつ昇り、月に着いたあとは通常の抽選に戻る", () => {
  for (let seed = 0; seed < 20; seed++) {
    const rng = dice(seed);
    const zone = takeOff("moon", rng);
    for (let stage = 2; stage <= climbTop; stage++) {
      play(zone, rng);
      assert.equal(zone.s.legend?.climb?.stage, stage);
    }
    for (let games = 0; zone.s.mode === "legend"; games++) {
      assert(games < 400);
      play(zone, rng);
    }
    assert.equal(zone.s.left, zone.s.legend?.total);
  }
});

await test("DUAL DRIVEの「復活」と「終了」は最後の1Gから始まり、そのあとは通常の抽選に戻る", () => {
  for (const luck of ["back", "end"] as const)
    for (let seed = 0; seed < 40; seed++) {
      const rng = dice(seed);
      const zone = takeOff(luck, rng);
      play(zone, rng);
      const { s } = zone;
      assert(flightOver(s));
      if (luck === "end") {
        assert.equal(s.mode, "bonus");
        assert.equal(s.left, s.legend?.total);
        continue;
      }
      assert.equal(s.mode, "legend");
      assert.equal(s.left, comebackGames);
      for (let i = 0; i < comebackGames; i++) {
        play(zone, rng);
        assert(!flightOver(s));
      }
    }
});

await test("デバッグから、DUAL DRIVEを最後まで遊んだDUAL BONUSへ移る", () => {
  for (let seed = 0; seed < 20; seed++) {
    const s = prepareStage(initial(), "pay", dice(seed));
    assert(s);
    assert.equal(s.mode, "bonus");
    assert(s.legend);
    assert(!s.legend.climb);
    assert(s.left > 0);
    assert.equal(s.coins, initial().coins + s.loan + s.totalOut - s.totalIn);
    assert.doesNotThrow(() =>
      readTransfer(writeTransfer({ s, sound: false, levels: {} })),
    );
  }
});

await test("選んだ枚数を毎ゲーム上乗せし、払い出しの残りに加える", () => {
  for (const payNote of payNotes) {
    const rng = dice(payNote);
    const s = prepareStage(initial(), "pay", rng);
    assert(s);
    const debug = { ...debugPreferences(), payNote };
    for (let i = 0; i < 5; i++) {
      const total: number = s.legend?.total ?? 0;
      play({ s, debug }, rng);
      assert.equal(s.legend?.value, payNote);
      assert.equal(s.legend.total, total + payNote);
      assert.equal(s.cherryStock, undefined);
    }
  }
  assert.equal(debugPreferences({ debug: { payNote: 100 } }).payNote, 100);
  assert.equal(debugPreferences({ debug: { payNote: 70 } }).payNote, undefined);
});
