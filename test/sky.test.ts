import assert from "node:assert/strict";
import test from "node:test";
import { drawRole } from "../src/engine/draw-role.ts";
import {
  drawTurn,
  leastFinale,
  leastLoad,
  mineLoads,
  openSky,
  rareRole,
  skyFloor,
  stopTurn,
  sum,
  validSky,
  type SkyAmount,
  type SkyTurn,
} from "../src/engine/sky.ts";
import type { Role } from "../src/engine/types.ts";
import { dice } from "./support.ts";

type Game = {
  a: SkyAmount;
  turn: SkyTurn;
  before: SkyAmount;
  role: Role;
  done: boolean;
};
// One game with the reels stopped from the right.
function play(a: SkyAmount, role: Role, rng: () => number): Game {
  const before = structuredClone(a);
  drawTurn(a, role, rng);
  let done = false;
  for (const [index, reel] of [2, 1, 0].entries()) {
    assert(!done, "an early stop closed the zone");
    assert(validSky(a));
    done = stopTurn(a, reel, index + 1);
  }
  assert(a.turn);
  if (!done) assert(validSky(a));
  return { a, turn: a.turn, before, role, done };
}
function zone(
  rng: () => number,
  watch: (game: Game) => void = () => {},
  role?: Role,
) {
  const a = openSky();
  for (;;) {
    assert(a.games < 200, "the zone never ends");
    const game = play(a, role ?? drawRole(rng()), rng);
    watch(game);
    if (game.done) return a;
  }
}
// Sampled zones keep every rule honest without listing each draw.
function sample(zones: number, watch: (game: Game) => void) {
  const rng = dice(20261223);
  for (let i = 0; i < zones; i++) zone(rng, watch);
}

await test("最低300枚、平均384枚で、550枚を超えるのは50回に1回ほど", () => {
  const rng = dice(385);
  const zones = 120_000;
  const totals = Array.from({ length: zones }, () => zone(rng).value);
  assert.equal(skyFloor, 300);
  assert.equal(
    totals.reduce((least, value) => Math.min(least, value)),
    skyFloor,
  );
  const mean = sum(totals) / zones;
  assert(Math.abs(mean - 384) < 2, String(mean));
  const over = totals.filter((value) => value > 550).length / zones;
  assert(over > 0.015 && over < 0.03, String(over));
});

await test("レバーで決めた枚数だけを、停止ごとに加算する", () => {
  sample(2000, ({ a, turn, before, done }) => {
    assert.equal(a.value, before.value + sum(turn.gains.flat()));
    assert.equal(a.games, before.games + 1);
    assert.equal(done, !turn.load && !turn.returns);
  });
});

await test("止めた順に玉を込め、4G目に全部と締めの一発を打ち上げる", () => {
  sample(2000, ({ a, turn, before }) => {
    if (turn.load) {
      const [first, second, third] = turn.load;
      assert.deepEqual(a.stock, [
        [...before.stock[0], third],
        [...before.stock[1], second],
        [...before.stock[2], first],
      ]);
      assert(sum(turn.load) >= leastLoad);
      assert.equal(a.value, before.value);
      assert.equal(a.left, before.left - 1);
      return;
    }
    const [first, second, third, finale] = turn.gains;
    assert.deepEqual([third, second, first], before.stock);
    assert.deepEqual(a.stock, [[], [], []]);
    assert.equal(finale.length, 1);
    if (before.games === mineLoads) assert(finale[0] >= leastFinale);
  });
});

await test("終わったように見えたゲームは、次のレバーからもう1G込めて打ち上げる", () => {
  let looked = 0;
  let fired = 0;
  sample(8000, ({ a, turn, before, done }) => {
    if (turn.load) return;
    if (before.games === mineLoads) fired++;
    else assert(done);
    // The round after a comeback holds one shell in each tube.
    const deep = before.games > mineLoads ? 1 : mineLoads;
    assert(before.stock.every((reel) => reel.length === deep));
    if (!turn.returns) return;
    looked++;
    assert(!done);
    assert.equal(a.left, 2);
  });
  const share = looked / fired;
  assert(share > 0.06 && share < 0.1, String(share));
});

await test("レア役を引いた1Gは、大きな玉か大きな締めになる", () => {
  for (const role of ["chance", "cherry", "strong", "middleCherry"] as const) {
    const least = role === "strong" || role === "middleCherry" ? 200 : 50;
    const rng = dice(7);
    for (let i = 0; i < 200; i++)
      zone(
        rng,
        ({ turn, before }) => {
          assert(rareRole(role));
          if (turn.load) assert(turn.load[2] >= least);
          else
            assert(turn.gains[3][0] >= (before.games > mineLoads ? 100 : 200));
        },
        role,
      );
  }
});

await test("虹は最上位だけに出て、赤は外れることがあり、大きな枚数も弱い色から出る", () => {
  const seen = { rainbow: 0, red: 0, doubt: 0, big: 0, quiet: 0 };
  sample(60_000, ({ turn, before }) => {
    const encore = before.games > mineLoads;
    if (turn.load || encore) return;
    const [finale] = turn.gains[3];
    const big = finale >= 250;
    if (turn.heat === 4) {
      seen.rainbow++;
      assert.equal(finale, 300);
    }
    if (turn.heat === 3) {
      seen.red++;
      if (!big) seen.doubt++;
    }
    if (big) {
      seen.big++;
      if (turn.heat < 2) seen.quiet++;
    }
  });
  assert(seen.rainbow > 100);
  const trust = 1 - seen.doubt / seen.red;
  assert(trust > 0.8 && trust < 0.99, "red " + trust);
  const quiet = seen.quiet / seen.big;
  assert(quiet > 0.08 && quiet < 0.3, "quiet " + quiet);
});

await test("保存された上乗せは、形と範囲が崩れていれば受け付けない", () => {
  const load = openSky();
  assert(!validSky(load), "a zone without a turn");
  drawTurn(load, "miss", dice(3));
  const fire = Object.assign(openSky(), { games: mineLoads, left: 1 });
  drawTurn(fire, "miss", dice(3));
  for (const a of [load, fire]) {
    assert(validSky(a));
    for (const edit of [
      { kind: "bonus" },
      { value: -10 },
      { value: 5 },
      { left: 0 },
      { left: mineLoads + 2 },
      { stock: [[], []] },
      { stock: [[15], [], []] },
      { stock: [[10, 10, 10, 10], [], []] },
      { games: Number.NaN },
    ])
      assert(!validSky(Object.assign(structuredClone(a), edit)));
    for (const edit of [
      { gains: [[], [], []] },
      { gains: [[-10], [], [], []] },
      { gains: [[], [], [], [150, 150]] },
      { heat: 5 },
      { returns: undefined },
      { load: [10] },
      { load: [10, 20, 15] },
    ]) {
      const copy = structuredClone(a);
      assert(copy.turn);
      Object.assign(copy.turn, edit);
      assert(!validSky(copy), JSON.stringify(edit));
    }
  }
});
