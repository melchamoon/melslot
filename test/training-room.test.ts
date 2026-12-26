import assert from "node:assert/strict";
import test from "node:test";
import { describe } from "../src/debug/draw-plans.ts";
import { startDebug } from "../src/debug/draw.ts";
import { debugPreferences } from "../src/debug/preferences.ts";
import { boostPhase } from "../src/engine/boost.ts";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { playLine } from "../src/play-lines.ts";
import {
  beforeSettlement,
  displayedScene,
  holdScene,
} from "../src/scene-view.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { screenPlace } from "../src/story.ts";
import { keyRate, talkIds, talkTitle } from "../src/training-room.ts";
import { chooseTalk } from "../src/talk-draw.ts";
import { talkPools, talks } from "../src/talks.ts";
import { fixTalkDraw, malformed, snapshot } from "./support.ts";

const reload = (s: GameState) => readTransfer(writeTransfer(snapshot(s))).s;
const spoken = (s: GameState) => playLine(displayedScene(s)).text;
const keys = talkPools.get("key")!.map(({ id }) => id);
const isKey = (s: GameState) => keys.includes(s.spin?.boostTalk ?? "");
const key = [
  "こっそり鍵借りちゃった。",
  "ふふっ。行く気まんまんだね。",
  "ちょっと寄り道してこっか。",
];

function turn(s: GameState, flag: Flag = "miss", roll = 0.98) {
  assert(start(s, flag, () => roll));
  delete s.scene;
  delete s.reply;
  const text = spoken(s);
  const before = beforeSettlement(s);
  for (const reel of [1, 0, 2]) assert(stop(s, reel));
  holdScene(s, before);
  return text;
}

await test("鍵の会話はレア役で始まる誘いだけの表示抽選。規定G・返事・見送り・滞在中・中段チェリーは対象外", (t) => {
  const draw = fixTalkDraw(0);
  t.after(draw.restore);
  let expected = 0;
  for (const role of ["cherry", "melon", "chance", "strong"] as const) {
    const s = initial();
    assert(start(s, role, () => 0.98));
    assert.equal(s.spin?.boostTalk, keys[0], role);
    assert.equal(draw.draws(), (expected += 2));
  }
  for (const [patch, role] of [
    [{ since: 50 }, "miss"],
    [{ since: 50 }, "replay"],
    [{ since: 50 }, "bell"],
    [{ since: 300 }, "miss"],
    [{ since: 301, boost: 16, boostView: "first" }, "cherry"],
    [{ since: 302, boost: 16, boostView: "second" }, "cherry"],
    [{ since: 310, boost: 10, boostView: "stage" }, "cherry"],
    [{}, "middleCherry"],
    [{}, "miss"],
  ] as const) {
    const s = { ...initial(), ...patch };
    assert(start(s, role, () => 0.98));
    assert(!isKey(s), role);
  }
});

await test("鍵の会話は一度決めたら停止・BET・再読込でも変わらず、突入と見送りの直前まで同じ", (t) => {
  const draw = fixTalkDraw(0);
  t.after(draw.restore);
  for (const [roll, last] of [
    [0.9, "miss"],
    [0.2, "stage"],
  ] as const) {
    let s = { ...initial(), since: 50 };
    const before = draw.draws();
    for (const [n, phase] of (["first", "second", last] as const).entries()) {
      // No direct award, the room, its length, no early practice.
      const draws = n ? [] : [0.9, roll];
      assert(start(s, n ? "miss" : "cherry", () => draws.shift() ?? 0.9));
      delete s.scene;
      delete s.reply;
      assert.equal(boostPhase(s), phase);
      const words = phase === "stage" ? "" : key[n];
      assert.equal(spoken(s), words);
      const held = beforeSettlement(s);
      for (const reel of [2, 0, 1]) {
        s = reload(s);
        assert.equal(spoken(s), words);
        assert(stop(s, reel));
      }
      holdScene(s, held);
      s = reload(s);
      assert.equal(spoken(s), words);
      if (!s.replay) assert(maxBet(s));
      s = reload(s);
      assert.equal(spoken(s), words);
    }
    // One draw for the key, one among its talks, and one for the picture of
    // the training room on arriving there.
    assert.equal(draw.draws(), before + (last === "stage" ? 3 : 2));
    assert.equal(
      screenPlace(displayedScene(s)) === "training-room",
      last === "stage",
    );
    turn(s);
    if (last === "miss") assert.equal(s.boostTalk, undefined);
  }
});

await test("鍵の有無で遊技の乱数の消費と抽選結果を変えない", (t) => {
  const results = [0, 0.999].map((roll) => {
    const draw = fixTalkDraw(roll);
    let used = 0;
    let seed = 17;
    const rng = () => {
      used++;
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647;
    };
    const s = initial({ place: "river", remaining: 500, pending: false });
    const words: string[] = [];
    for (let i = 0; i < 40; i++) {
      s.daily = { place: "river", remaining: 500, pending: false };
      assert(start(s, i % 9 ? "" : "cherry", rng));
      delete s.scene;
      delete s.reply;
      words.push(spoken(s));
      for (const reel of s.spin?.nav ?? [0, 1, 2]) assert(stop(s, reel));
    }
    draw.restore();
    // The words, their history and the picture belong to the display alone.
    const { boostTalk: _, talks: shown, scenery: _picture, ...game } = s;
    assert(shown);
    return { used, game, words };
  });
  t.diagnostic("draws: " + results[0].used);
  assert.equal(results[0].used, results[1].used);
  assert.deepEqual(results[0].game, results[1].game);
  assert.notDeepEqual(results[0].words, results[1].words);
});

await test("次の誘いや直撃に前の鍵を持ち越さない。中段チェリーで会話を終了", (t) => {
  const draw = fixTalkDraw(0);
  t.after(draw.restore);
  const s = initial({ place: "night", remaining: 40, pending: false });
  assert.equal(turn(s, "cherry"), key[0]);
  assert(start(s, "middleCherry", () => 0.98));
  delete s.scene;
  delete s.reply;
  assert.equal(spoken(s), "");
  assert(s.parody);
  for (const reel of [0, 1, 2]) assert(stop(s, reel));
  assert(start(s, "miss", () => 0.98));
  for (const reel of s.spin?.nav ?? [0, 1, 2]) assert(stop(s, reel));
  assert.equal(s.boostTalk, undefined);

  const other = { ...initial(), since: 10 };
  turn(other, "cherry");
  turn(other);
  turn(other);
  assert(start(other, "miss", () => 0.98));
  assert.equal(boostPhase(other), "");
  for (const reel of [0, 1, 2]) assert(stop(other, reel));
  other.since = 150;
  assert(start(other, "miss", () => 0.98));
  assert.equal(boostPhase(other), "first");
  assert.equal(talks.get(other.spin!.boostTalk!)?.pool, "invite");
  assert.notEqual(spoken(other), key[0]);
});

await test("識別子が欠けている場合や未知の識別子では、遊技状態を保って言葉だけを外す", (t) => {
  const draw = fixTalkDraw(0);
  t.after(draw.restore);
  const s = initial();
  turn(s, "cherry");
  delete s.scene;
  delete s.reply;
  assert(start(s, "miss", () => 0.98));
  assert.equal(spoken(s), key[1]);
  for (const id of [undefined, "daily.key.stolen", 4, null, "constructor"]) {
    const old: Record<string, unknown> = { ...structuredClone(s) };
    if (id === undefined) delete old.boostTalk;
    else old.boostTalk = id;
    const saved = readTransfer(
      malformed({ s: old, sound: true, levels: {} }),
    ).s;
    assert.equal(saved.boostTalk, undefined, String(id));
    assert.equal(boostPhase(saved), "second");
    assert.equal(saved.coins, s.coins);
    assert.equal(saved.games, s.games);
    assert.equal(saved.boost, s.boost);
    assert.equal(spoken(saved), "");
  }
});

await test("デバッグで全誘いの突入・見送りを再現し、どの会話にも見出しがある", () => {
  assert.equal(talkIds.length, 247);
  assert(talkIds.every((id) => talkTitle(id)));
  for (const id of talkIds) {
    const runs = ["first", "miss"].map((phase) => {
      const { data } = describe("boost", { boostPhase: phase, boostTalk: id });
      assert.equal(data.boostTalk, id);
      const s = initial();
      const prefs = debugPreferences({
        debug: { force: "boost", details: data },
      });
      assert(startDebug(s, prefs, () => 0.98));
      delete s.scene;
      delete s.reply;
      const lines = [spoken(s)];
      for (const reel of [0, 1, 2]) assert(stop(s, reel));
      lines.push(turn(s), turn(s));
      return { lines, place: screenPlace(displayedScene(s)) };
    });
    const [entry, miss] = runs;
    assert.equal(entry.lines[0], talks.get(id)!.turns[0][0].text);
    assert.deepEqual(entry.lines.slice(0, 2), miss.lines.slice(0, 2));
    assert.equal(entry.lines[2], "");
    assert.notEqual(miss.lines[2], "");
    assert.equal(entry.place, "training-room");
    assert.notEqual(miss.place, "training-room");
  }
});

await test("鍵の率は5組の合計で対象のレバーだけに掛かる", () => {
  const s = initial();
  assert(start(s, "melon", () => 0.98));
  for (const [roll, borrowed] of [
    [keyRate - 0.0001, true],
    [keyRate, false],
  ] as const) {
    chooseTalk(s, () => roll);
    assert.equal(isKey(s), borrowed);
  }
});

await test("鍵は5組すべてが出て、履歴がある限り直前と同じ台本を続けない", () => {
  assert.equal(keys.length, 5);
  let seed = 11;
  const rng = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const seen: string[] = [];
  // On a holiday only the keys without pictures are told.
  const s = initial({ place: "night", remaining: 40, pending: false });
  for (let i = 0; i < 200; i++) {
    s.since = 50;
    s.boost = 0;
    s.boostView = "";
    delete s.boostTalk;
    delete s.boostRare;
    // A forced role would keep the talk out of the history.
    assert(start(s, "melon", () => 0.98));
    s.spin!.forced = false;
    let first = true;
    chooseTalk(s, () => {
      const roll = first ? 0 : rng();
      first = false;
      return roll;
    });
    assert(isKey(s));
    seen.push(s.spin!.boostTalk!);
    for (const reel of [0, 1, 2]) assert(stop(s, reel));
    if (!s.replay) assert(maxBet(s));
  }
  assert.deepEqual([...new Set(seen)].sort(), [...keys].sort());
  assert(seen.every((id, i) => id !== seen[i - 1]));
});
