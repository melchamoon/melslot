import test from "node:test";
import assert from "node:assert/strict";
import {
  dailyDuration,
  dailyLocations,
  isDailyPlace,
  newDaily,
} from "../src/daily-stage.ts";
import { initial, start, stop, maxBet } from "../src/engine/game.ts";
import { screenPlace, cues } from "../src/story.ts";
import { playLine, closingReply, keepReply } from "../src/play-lines.ts";
import { restoreGameState } from "../src/save-state.ts";

await test("初回10択・以降9択、滞在境界と会話組数", () => {
  const places = Object.keys(dailyLocations).filter(isDailyPlace);
  for (const previous of [undefined, ...places] as const) {
    const choices = places.filter((place) => place !== previous);
    const reached = new Set<string>();
    for (let i = 0; i < choices.length; i++) {
      const daily = newDaily(previous, () => (i + 0.5) / choices.length);
      reached.add(daily.place);
      assert.notEqual(daily.place, previous);
    }
    assert.deepEqual([...reached], choices);
  }
  for (const [r, length] of [
    [0, 24],
    [0.0999, 24],
    [0.1, 32],
    [0.2999, 32],
    [0.3, 40],
    [0.6999, 40],
    [0.7, 48],
    [0.8999, 48],
    [0.9, 56],
    [0.9999, 56],
  ])
    assert.equal(dailyDuration(r), length);
  for (const place of places) assert.equal(cues[place].length, 6);
});

function turn(s: ReturnType<typeof initial>) {
  for (const i of [0, 1, 2]) assert(stop(s, i));
}

await test("滞在終了と返答は第三停止で保持し、BET・途中復元後の次レバーで一度切替", () => {
  let s = initial({ place: "night", remaining: 1, pending: false });
  s.games = 4;
  s.since = 10;
  assert(start(s, "miss", () => 0.98));
  assert(stop(s, 0));
  s = restoreGameState(structuredClone(s));
  assert.equal(s.daily.remaining, 1);
  assert(stop(s, 1));
  const reply = closingReply(s);
  assert(reply);
  assert(stop(s, 2));
  keepReply(s, reply);
  assert.equal(playLine(s).text, reply.text);
  assert.deepEqual(s.daily, { place: "night", remaining: 0, pending: true });
  assert(maxBet(s));
  s = restoreGameState(structuredClone(s));
  assert.equal(screenPlace(s), "night");
  assert.equal(playLine(s).text, reply.text);
  assert(start(s, "miss", () => 0.98));
  assert.notEqual(screenPlace(s), "night");
  const next = structuredClone(s.daily);
  assert.deepEqual(restoreGameState(structuredClone(s)).daily, next);
  turn(s);
  assert.equal(s.daily.remaining, next.remaining - 1);
});

await test("高確前兆・見送り・公園では切替待ちを消化せず、日常復帰で切り替える", () => {
  const s = initial({ place: "duo", remaining: 0, pending: true });
  s.since = 10;
  assert(start(s, "cherry", () => 0.98));
  turn(s);
  for (let i = 0; i < 2; i++) {
    assert(start(s, "miss", () => 0.98));
    assert.equal(screenPlace(s), "duo");
    turn(s);
    assert(s.daily.pending);
  }
  assert(start(s, "miss", () => 0.98));
  assert.notEqual(screenPlace(s), "duo");
  turn(s);
  const p = initial({ place: "walk", remaining: 0, pending: true });
  for (let i = 0; i < 32; i++) {
    assert(start(p, "", () => 0.98));
    assert.equal(screenPlace(p), "night-park");
    turn(p);
    assert(p.daily.pending);
  }
  assert(start(p, "miss", () => 0.98));
  assert.notEqual(screenPlace(p), "walk");
  assert(!p.daily.pending);
});

await test("旧セーブは日常状態だけ初期化して遊技を復元する", () => {
  const s = initial();
  s.since = 26;
  assert(start(s, "bell", () => 0.98));
  assert(stop(s, 0));
  const old = structuredClone(s);
  Reflect.deleteProperty(old, "daily");
  const restored = restoreGameState(old);
  const { daily, ...game } = restored;
  assert(daily.remaining >= 24);
  assert.equal(daily.pending, false);
  assert.deepEqual(game, old);
});

await test("滞在途中の公園と楽屋は残りGを保持し、復帰後も同じ場所を続ける", () => {
  for (const [since, role, roll, specialGames] of [
    [100, "", 0.98, 32],
    [50, "miss", 0.249, 18],
  ] as const) {
    const s = initial({ place: "river", remaining: 3, pending: false });
    s.since = since;
    for (let i = 0; i < specialGames; i++) {
      assert(start(s, i ? "miss" : role, () => (i ? 0.98 : roll)));
      turn(s);
      assert.deepEqual(s.daily, {
        place: "river",
        remaining: 3,
        pending: false,
      });
    }
    assert(start(s, "miss", () => 0.98));
    assert.equal(screenPlace(s), "river");
    turn(s);
    assert.equal(s.daily.remaining, 2);
  }
});
