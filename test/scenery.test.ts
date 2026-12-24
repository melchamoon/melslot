import assert from "node:assert/strict";
import test from "node:test";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import { awaitsJudge } from "../src/engine/live-judge.ts";
import type { GameState } from "../src/engine/types.ts";
import { restoreGameState } from "../src/save-state.ts";
import {
  altScenery,
  drawScenery,
  sceneryRates,
  settleScenery,
} from "../src/scenery.ts";
import { screenPlace } from "../src/story.ts";
import { fixTalkDraw } from "./support.ts";

const reload = (s: GameState) => restoreGameState(structuredClone(s));
const at = (place: "duo" | "river" | "diner") => ({
  place,
  remaining: 40,
  pending: false,
});

await test("背景の差分は到着で一度だけ選び、離れるまで停止・BET・再読込でも変えない", () => {
  let draws = 0;
  const hit = () => (draws++, 0);
  const s = initial(at("diner"));
  settleScenery(s, hit);
  assert.deepEqual([draws, altScenery(s, "diner")], [0, false]);
  s.daily = at("river");
  settleScenery(s, hit);
  assert.deepEqual([draws, altScenery(s, "river")], [1, true]);
  for (let i = 0; i < 20; i++) {
    settleScenery(s, () => 0.999);
    assert(altScenery(reload(s), "river"));
  }
  // The other places never borrow the record, and each arrival draws again.
  assert(!altScenery(s, "duo"));
  s.daily = at("duo");
  settleScenery(s, () => 0.999);
  assert(!altScenery(s, "duo") && !altScenery(s, "river"));
});

await test("見送りになる誘いを受けても、滞在中の背景は同じ", (t) => {
  t.after(fixTalkDraw(0.999).restore);
  let s = { ...initial(at("river")), since: 50 };
  s.scenery = { place: "river", alt: true };
  for (let game = 0; game < 4; game++) {
    const draws = game ? [] : [0.9, 0.9];
    assert(start(s, game ? "miss" : "cherry", () => draws.shift() ?? 0.9));
    assert.equal(screenPlace(s), "river");
    for (const reel of [1, 0, 2]) {
      s = reload(s);
      assert(altScenery(s, "river"));
      assert(stop(s, reel));
    }
    if (!s.replay) assert(maxBet(s));
    assert(altScenery(s, "river"));
  }
});

await test("背景の抽選は遊技の乱数を使わず、当否と結果を変えない", () => {
  const runs = [0, 0.999].map((roll) => {
    const draw = fixTalkDraw(roll);
    let seed = 23;
    let used = 0;
    const rng = () => {
      used++;
      return (seed = (seed * 48271) % 2147483647) / 2147483647;
    };
    const s = initial(at("duo"));
    for (let i = 0; i < 300; i++) {
      s.coins = 500;
      assert(start(s, "", rng));
      delete s.scene;
      delete s.reply;
      for (const reel of s.spin?.nav ?? [0, 1, 2]) assert(stop(s, reel));
      if (awaitsJudge(s)) break;
    }
    draw.restore();
    return [used, s.games, s.totalIn, s.totalOut, s.mode, s.since];
  });
  assert.deepEqual(runs[0], runs[1]);
});

await test("旧セーブは見えていた背景のまま始まり、壊れた記録は背景だけを外す", () => {
  const s = initial(at("river"));
  delete s.scenery;
  settleScenery(s, () => 0);
  assert(!altScenery(s, "river"));
  for (const scenery of [
    null,
    3,
    { place: "river" },
    { place: 1, alt: true },
  ]) {
    const saved = Object.assign(structuredClone(s), { scenery });
    const old = reload(saved);
    assert.equal(old.scenery, undefined);
    assert.equal(old.coins, s.coins);
  }
  // A place without a second picture can never claim one.
  s.scenery = { place: "diner", alt: true };
  assert(!altScenery(reload(s), "diner"));
});

await test("差分は低い率で、通常の背景のほうが多い", () => {
  for (const [place, rate] of Object.entries(sceneryRates)) {
    assert(rate > 0 && rate < 0.25);
    assert(drawScenery(place, () => rate - 0.0001).alt);
    assert(!drawScenery(place, () => rate).alt);
  }
  assert(!drawScenery("store", () => 0).alt);
});
