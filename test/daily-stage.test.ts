import { buy, progress } from "../src/skills/progress.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {
  dailyDuration,
  dailyLocations,
  isDailyPlace,
  newDaily,
} from "../src/daily-stage.ts";
import { initial, start, stop, maxBet } from "../src/engine/game.ts";
import { screenPlace } from "../src/story.ts";
import { playLine, closingReply, keepReply } from "../src/play-lines.ts";
import { restoreGameState } from "../src/save-state.ts";
import { readTransfer } from "../src/storage.ts";
import { fixTalkDraw, malformed, snapshot } from "./support.ts";

await test("初回10択・以降9択、滞在境界", () => {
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
});

function turn(s: ReturnType<typeof initial>) {
  for (const i of [0, 1, 2]) assert(stop(s, i));
}

await test("滞在終了と返答は第三停止で保持し、BET・途中復元後の次レバーで一度切替", (t) => {
  t.after(fixTalkDraw(0).restore);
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
  const { text } = playLine(s);
  assert(text);
  assert.deepEqual(s.daily, {
    place: "night",
    remaining: 0,
    pending: true,
    outing: { art: "gate", next: ["locker", "passage"], remaining: 11 },
  });
  assert(maxBet(s));
  s = restoreGameState(structuredClone(s));
  assert.equal(screenPlace(s), "night");
  assert.equal(playLine(s).text, text);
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
  p.liveEnded = true;
  p.games = 6000;
  assert(buy(p, "stageMove"));
  progress(p).destination = "river";
  for (let i = 0; i < 32; i++) {
    assert(start(p, "", () => 0.98));
    assert.equal(screenPlace(p), "night-park");
    assert.equal(p.skills?.destination, "river");
    turn(p);
    assert(p.daily.pending);
  }
  assert(start(p, "miss", () => 0.98));
  assert.equal(screenPlace(p), "river");
  assert.equal(p.skills?.destination, undefined);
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

await test("滞在途中の公園と特訓場からは残りGに関わらず新しい場所へ復帰する", () => {
  for (const [since, role, roll, specialGames] of [
    [100, "", 0.98, 32],
    [50, "miss", 0.249, 18],
  ] as const) {
    let s = initial({ place: "river", remaining: 3, pending: false });
    s.since = since;
    for (let i = 0; i < specialGames; i++) {
      assert(start(s, i ? "miss" : role, () => (i ? 0.98 : roll)));
      turn(s);
      assert.equal(s.daily.place, "river");
      assert.equal(s.daily.remaining, 3);
      if (i === specialGames - 1) assert.equal(s.daily.returnPending, true);
    }
    s = restoreGameState(structuredClone(s));
    assert(start(s, "miss", () => 0.98));
    assert.notEqual(screenPlace(s), "river");
    assert.equal(s.daily.returnPending, undefined);
    assert(s.daily.remaining >= 24);
    const remaining = s.daily.remaining;
    turn(s);
    assert.equal(s.daily.remaining, remaining - 1);
  }
});

await test("規定Gまで24Gなら日常を切り替え、23G以下なら保留する", () => {
  for (const gate of [51, 101, 151, 251, 301, 401, 501, 601, 701, 750]) {
    for (const distance of [24, 23, 1]) {
      const s = initial({ place: "night", remaining: 0, pending: true });
      s.since = gate - distance - 1;
      assert(start(s, "miss", () => 0.98));
      assert.equal(s.daily.place === "night", distance < 24);
      assert.equal(s.daily.pending, distance < 24);
      assert.equal(s.since, gate - distance - 1);
      turn(s);
    }
  }
});

await test("公園への移行直前でもCZからの復帰は新しい場所を選ぶ", () => {
  let s = initial({ place: "diner", remaining: 32, pending: false });
  s.mode = "cz";
  s.left = 0;
  s.since = 97;
  s.games = 97;
  assert(start(s, "miss", () => 0.98));
  turn(s);
  assert.equal(s.mode, "normal");
  assert(s.daily.returnPending);
  s = restoreGameState(structuredClone(s));
  assert(start(s, "miss", () => 0.98));
  turn(s);
  assert(s.daily.returnPending);
  // A save from before the return flag existed may be on the result card.
  assert(s.resultNotice);
  delete s.daily.returnPending;
  s = restoreGameState(structuredClone(s));
  assert(start(s, "miss", () => 0.98));
  assert.notEqual(screenPlace(s), "diner");
  const next = structuredClone(s.daily);
  assert.deepEqual(restoreGameState(structuredClone(s)).daily, next);
  turn(s);
  assert(start(s, "miss", () => 0.98));
  assert.equal(screenPlace(s), "night-park");
});

await test("背景が変わらない見送り後は滞在途中の場所を引き直さない", () => {
  const s = initial({ place: "river", remaining: 30, pending: false });
  s.since = 10;
  for (const flag of ["cherry", "miss", "miss", "miss"] as const) {
    assert(start(s, flag, () => 0.98));
    assert.equal(screenPlace(s), "river");
    assert.equal(s.daily.returnPending, undefined);
    turn(s);
  }
  assert.equal(s.daily.remaining, 29);
});

await test("旧選曲画面のセーブは同じ滞在をめるの部屋で続け、消えた台詞だけを出さない", () => {
  const s = initial({ place: "duo", remaining: 17, pending: false });
  s.games = s.since = 48;
  assert(start(s, "miss", () => 0.98));
  turn(s);
  delete s.daily.outing;
  const old = {
    game: s.games,
    text: "ふふ、もう決めてあるよ。",
    strong: false,
  };
  const restored = readTransfer(
    malformed({ ...snapshot(s), s: { ...s, reply: old } }),
  ).s;
  assert.equal(screenPlace(restored), "duo");
  assert.equal(dailyLocations[restored.daily.place], "めるの部屋");
  s.daily.outing = {
    art: "bed",
    next: ["album", "room-window"],
    remaining: 12,
  };
  assert.deepEqual(restored.daily, s.daily);
  assert.equal(playLine(restored).text, "");
  assert.equal(restored.reply, undefined);
  assert.deepEqual(restored, s);
});

await test("移動予約は滞在終了まで待ち、復元後の次の移動で一度だけ使う", () => {
  let s = initial({ place: "night", remaining: 1, pending: false });
  s.games = 6000;
  s.since = 10;
  assert(buy(s, "stageMove"));
  progress(s).destination = "arcade";
  assert(start(s, "miss", () => 0.98));
  assert.equal(s.daily.place, "night");
  turn(s);
  s = restoreGameState(structuredClone(s));
  assert.equal(s.skills?.destination, "arcade");
  assert(start(s, "miss", () => 0.98));
  assert.equal(s.daily.place, "arcade");
  assert.equal(s.skills?.destination, undefined);
  assert.equal(
    restoreGameState(structuredClone(s)).skills?.destination,
    undefined,
  );
});
