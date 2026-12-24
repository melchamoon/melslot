import assert from "node:assert/strict";
import test from "node:test";
import { enterDaily, isDailyPlace } from "../src/daily-stage.ts";
import { startDebug } from "../src/debug/draw.ts";
import { debugPreferences } from "../src/debug/preferences.ts";
import {
  inviteDetails,
  placeTalk,
  routeTurns,
  startTalk,
  talkGroups,
  talkRoutes,
} from "../src/debug/talk-stage.ts";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import { practiceDisplay } from "../src/engine/practice.ts";
import type { GameState } from "../src/engine/types.ts";
import { pictures } from "../src/outing.ts";
import {
  closingReply,
  comingArt,
  keepReply,
  playLine,
} from "../src/play-lines.ts";
import { restoreGameState } from "../src/save-state.ts";
import { readTransfer } from "../src/storage.ts";
import {
  beforeSettlement,
  displayedScene,
  holdScene,
} from "../src/scene-view.ts";
import { screenPlace } from "../src/story.ts";
import { chooseTalk, pickTalk, talkRates } from "../src/talk-draw.ts";
import { talkPool } from "../src/talk-pool.ts";
import {
  practiceBeat,
  talkArt,
  talkBeat,
  talkPools,
  talks,
} from "../src/talks.ts";
import { talkIds } from "../src/training-room.ts";
import { fixTalkDraw, malformed, snapshot } from "./support.ts";

const reload = (s: GameState) => restoreGameState(structuredClone(s));
const imported = (s: object) =>
  readTransfer(malformed({ ...snapshot(initial()), s })).s;
const sequence = (seed: number) => () =>
  (seed = (seed * 48271) % 2147483647) / 2147483647;
function daily(patch: Partial<GameState> = {}) {
  return {
    ...initial({ place: "diner", remaining: 40, pending: false }),
    since: 10,
    games: 10,
    coins: 99999,
    ...patch,
  };
}
function lever(s: GameState, prefs = debugPreferences(), rng = sequence(41)) {
  assert(startDebug(s, prefs, rng));
  delete s.scene;
  delete s.reply;
}
function close(s: GameState, reel: number) {
  const before = beforeSettlement(s);
  const reply = closingReply(s);
  assert(stop(s, reel));
  holdScene(s, before);
  keepReply(s, reply);
}

await test("全会話・全オチを本番の抽選と停止で流し、段階ごとの再読込でも同じ言葉と絵になる", () => {
  assert.equal(
    new Set(talkGroups.flatMap((group) => group.talks)).size,
    talks.size,
  );
  for (const talk of talks.values()) {
    const { id, turns, endings } = talk;
    if (turns.length > 1) continue;
    for (const ending of [undefined, ...endings.map((e) => e.id)]) {
      const s = initial();
      placeTalk(s, id);
      const { coins, games } = s;
      const choice = { id, ...(ending ? { ending } : {}) };
      lever(s, { ...debugPreferences(), talk: choice });
      assert.deepEqual(s.spin?.talk, choice, id);
      assert.equal(talkPool(s), talk.pool);
      // A reserved conversation is not part of the player's own history.
      assert.equal(s.talks, undefined);
      const art = comingArt(s);
      const order = s.spin?.nav ?? [2, 0, 1];
      for (let n = 0; n < 3; n++) {
        const beat = talkBeat(choice, n)!;
        const line = playLine(s);
        for (const key of ["speaker", "text", "mood", "art", "aside"] as const)
          assert.deepEqual(line[key], beat[key], id);
        if (beat.art) assert(art.includes(beat.art));
        assert.deepEqual(playLine(reload(s)), line, id);
        if (n < 2) assert(stop(s, order[n]));
      }
      close(s, order[2]);
      assert.equal(s.games, games + 1);
      assert(s.coins >= coins - 3);
      const last = playLine(displayedScene(s));
      // Only the route of its own leads to the practice.
      assert(!displayedScene(s).practiceNext, id);
      // A freeze or a result may take the screen.
      if (!s.reply) continue;
      assert.equal(last.text, talkBeat(choice, 3)!.text, id);
      if (!s.replay) assert(maxBet(s));
      assert.deepEqual(playLine(displayedScene(reload(s))), last, id);
    }
  }
});

await test("誘いは全会話で突入と見送りが2G目まで同じ。見送りは専用のひと言で日常に戻る", () => {
  for (const { id, turns, pool } of talks.values()) {
    if (turns.length < 3) continue;
    const runs = (["", "miss"] as const).map((route) => {
      const s = initial();
      placeTalk(s, id);
      const { place } = s.daily;
      const prefs = debugPreferences({
        debug: { force: "boost", details: inviteDetails(id, route) },
      });
      const lines = [];
      for (let game = 0; game < 3; game++) {
        lever(s, prefs, () => 0.98);
        for (let n = 0; n < 3; n++) {
          lines.push(playLine(s));
          assert.deepEqual(playLine(reload(s)), lines.at(-1), id);
          assert(stop(s, n));
        }
        lines.push(playLine(displayedScene(s)));
        if (pool.startsWith("invite.") && (game < 2 || route === "miss"))
          assert.equal(s.daily.place, place);
      }
      return lines;
    });
    const [entry, miss] = runs;
    assert.deepEqual(entry.slice(0, 8), miss.slice(0, 8), id);
    assert.deepEqual(
      miss.map(({ text }) => text),
      turns.flat().map(({ text }) => text),
      id,
    );
    assert(
      entry.slice(8).every(({ text }) => !text),
      id,
    );
  }
});

await test("練習へ移る会話は全会話で第2停止まで通常と同じ。第3停止の返事をBETと再読込で保ち、次のレバーで練習に入る", () => {
  let ways = 0;
  for (const talk of talks.values()) {
    const { id, turns } = talk;
    for (const [route] of talkRoutes(talk)) {
      if (!route.startsWith("practice")) continue;
      ways++;
      const s = initial();
      placeTalk(s, id);
      const { games } = s;
      const details = inviteDetails(id, route);
      const prefs = debugPreferences(
        details ? { debug: { force: "boost", details } } : undefined,
      );
      if (!details) prefs.talk = { id, practice: true };
      lever(s, prefs);
      const place = screenPlace(s);
      const [turn] = routeTurns(talk, route);
      const art = comingArt(s);
      const order = s.spin?.nav ?? [2, 0, 1];
      for (let n = 0; n < 3; n++) {
        const { text, speaker } = turns[turn][n];
        const line = playLine(s);
        assert.deepEqual([line.text, line.speaker], [text, speaker], id);
        assert.deepEqual(playLine(reload(s)), line, id);
        if (n < 2) assert(stop(s, order[n]));
      }
      close(s, order[2]);
      assert.equal(s.games, games + 1);
      assert(displayedScene(s).practiceNext, id);
      const call = playLine(displayedScene(s));
      assert.deepEqual(call, { ...practiceBeat(id, turn), strong: true }, id);
      if (call.art) assert(art.includes(call.art), id);
      if (!s.replay) assert(maxBet(s));
      const saved = reload(s);
      assert.deepEqual(playLine(displayedScene(saved)), call, id);
      assert.equal(screenPlace(displayedScene(saved)), place, id);
      assert.equal(practiceDisplay(displayedScene(saved)), null, id);
      lever(saved, debugPreferences(), () => 0.98);
      assert.equal(playLine(displayedScene(saved)).text, "", id);
      assert.equal(practiceDisplay(displayedScene(saved))?.left, 8, id);
    }
  }
  // Both games of an invitation, and the only one of the other ordinary talks.
  const pools = [...talks.values()].map(({ pool }) => pool);
  const once = pools.filter((pool) => /^(daily|studio)/.test(pool)).length;
  assert.equal(ways, talkIds.length * 2 + once);
});

await test("レバーで一度だけ選ぶ。描画・停止・再読込は選び直さず、遊技の乱数も使わない", (t) => {
  const draw = fixTalkDraw(0);
  t.after(draw.restore);
  const used = [0, 0.999].map((roll) => {
    const picked = fixTalkDraw(roll);
    let calls = 0;
    const s = daily();
    assert(start(s, "miss", () => (calls++, 0.98)));
    const drawn = picked.draws();
    const talk = structuredClone(s.spin?.talk);
    for (const reel of [1, 2, 0]) {
      playLine(s);
      assert.deepEqual(reload(s).spin?.talk, talk);
      assert(stop(s, reel));
    }
    assert.equal(picked.draws(), drawn);
    picked.restore();
    return { calls, coins: s.coins, talk };
  });
  assert.equal(used[0].calls, used[1].calls);
  assert.equal(used[0].coins, used[1].coins);
  assert(used[0].talk);
  assert.equal(used[1].talk, undefined);
});

await test("会話の直後は休み、続けて黙るほど出やすく、長い空白には必ず入る", () => {
  const { rest, long, limit, base, longRate } = talkRates;
  assert(base < longRate);
  for (const [quiet, roll, speaks] of [
    [0, 0, false],
    [rest - 1, 0, false],
    [rest, base - 0.01, true],
    [rest, base, false],
    [long - 1, base, false],
    [long, base, true],
    [long, longRate, false],
    [limit, 0.999, true],
  ] as const) {
    const s = daily({ games: 100, talks: { recent: [], last: 99 - quiet } });
    assert(start(s, "miss", () => 0.98));
    const rolls = [roll];
    chooseTalk(s, () => rolls.shift() ?? 0.5);
    s.talks = { recent: [], last: 99 - quiet };
    const again = [roll];
    chooseTalk(s, () => again.shift() ?? 0.5);
    assert.equal(!!s.spin?.talk, speaks, String([quiet, roll]));
  }
});

await test("履歴は出した会話だけを残し、場所を離れても同じ会話と話題をしばらく避ける", () => {
  const s = daily();
  const rng = sequence(7);
  const seen: string[] = [];
  for (let i = 0; i < 400; i++) {
    const place = i % 80 < 40 ? "diner" : "store";
    // The picture turns every 12 games on average, as it does in play.
    const [art] = pictures[place][Math.floor(i / 12) % 3];
    const outing = { art, next: [], remaining: 12 };
    s.daily = { place, remaining: 40, pending: false, outing };
    s.since = 10;
    s.boost = 0;
    s.boostView = "";
    const before = structuredClone(s.talks);
    // A forced role would keep the talk out of the history.
    assert(start(s, "", () => 0.98));
    // Replace the live draw by a reproducible one.
    if (before) s.talks = structuredClone(before);
    else delete s.talks;
    chooseTalk(s, rng);
    const id = s.spin?.talk?.id;
    if (id) seen.push(id);
    else assert.deepEqual(s.talks, before);
    for (const reel of [0, 1, 2]) assert(stop(s, reel));
    assert((s.talks?.recent.length ?? 0) <= 48);
  }
  assert(seen.length > 60);
  for (const [i, id] of seen.entries()) {
    assert(!seen.slice(Math.max(0, i - 20), i).includes(id), id);
    const { group } = talks.get(id)!;
    if (group.startsWith("#"))
      for (const near of seen.slice(Math.max(0, i - 4), i))
        assert.notEqual(talks.get(near)!.group, group, id + " " + near);
  }
  assert.equal(s.talks?.recent.at(-1), seen.at(-1));
  assert.deepEqual(reload(s).talks, s.talks);
});

await test("日常の会話は表示中の絵に合うものだけを選び、合う会話はすべて出る", () => {
  const rng = sequence(11);
  const told = new Set<string>();
  for (const place of Object.keys(pictures).filter(isDailyPlace))
    for (const [art] of pictures[place]) {
      const pool = talkPools.get("daily." + place)!;
      const fit = pool.filter((talk) => talk.pictures?.includes(art) ?? true);
      const seen = new Set<string>();
      const s = daily({
        daily: {
          place,
          remaining: 40,
          pending: false,
          outing: { art, next: [], remaining: 12 },
        },
      });
      assert(start(s, "miss", () => 0.98));
      s.talks = { recent: [], last: 0 };
      for (let i = 0; i < 600; i++) {
        s.games += 20;
        s.spin!.forced = false;
        chooseTalk(s, rng);
        seen.add(s.spin!.talk!.id);
      }
      assert.deepEqual([...seen].sort(), fit.map(({ id }) => id).sort());
      for (const id of seen) told.add(id);
    }
  // Every conversation of the ten places has a picture to be told over.
  for (const { id, pool } of talks.values())
    assert.equal(told.has(id), pool.startsWith("daily."), id);
});

await test("私服で過ごす休日のおでかけでは、ジャージ姿の絵が付いた共通の誘いと鍵の会話を選ばない", () => {
  const rng = sequence(5);
  for (const [place, role, pool, count] of [
    ["outing", "miss", "invite", 6],
    ["night", "miss", "invite", 12],
    ["outing", "cherry", "key", 3],
    ["night", "cherry", "key", 5],
  ] as const) {
    const s = {
      ...initial({ place, remaining: 40, pending: false }),
      since: 50,
      games: 50,
    };
    assert(start(s, role, () => 0.98));
    const seen = new Set<string>();
    for (let i = 0; i < 4000; i++) {
      s.spin!.forced = false;
      chooseTalk(s, rng);
      const { id, pool: from } = talks.get(s.spin!.boostTalk!)!;
      if (from !== pool) continue;
      seen.add(id);
      if (place === "outing") assert.deepEqual(talkArt({ id }), [], id);
    }
    assert.equal(seen.size, count, place + " " + pool);
  }
});

await test("デバッグの会話は合う絵で流す。表示中の絵が合えば保ち、予約後に絵を替えたら流さない", () => {
  for (const talk of talks.values()) {
    if (!talk.pictures) continue;
    const { id, pool, pictures: marks } = talk;
    const place = pool.slice("daily.".length);
    assert(isDailyPlace(place));
    for (const [art] of pictures[place]) {
      const own = enterDaily(place, art);
      const s = initial();
      placeTalk(s, id, own);
      const shown = s.daily.outing!.art;
      assert.equal(s.daily.place, place);
      assert(marks.includes(shown), id);
      if (marks.includes(art)) assert.deepEqual(s.daily, own);
      const moved = structuredClone(s);
      moved.daily = own;
      assert.equal(
        startTalk(moved, { id }, () => 0.98),
        marks.includes(art),
        id,
      );
      assert(
        startTalk(s, { id }, () => 0.98),
        id,
      );
      assert.equal(s.daily.outing!.art, shown);
    }
  }
  // An invitation that shows the jerseys leaves the holiday first.
  const s = initial(enterDaily("outing"));
  placeTalk(s, "daily.invite.hands", enterDaily("outing"));
  assert.equal(s.daily.place, "night");
});

await test("候補が足りないときは古い履歴から戻し、台本の外からは選ばない", () => {
  for (const [pool, list] of talkPools) {
    const all = list.map(({ id }) => id);
    const { id } = pickTalk(list, all, () => 0);
    assert(all.includes(id), pool);
    // The newest one only returns when it is the only conversation.
    if (list.length > 1) assert.notEqual(id, all.at(-1), pool);
  }
});

await test("主オチと別オチの重みは会話の重みから独立し、それぞれ実際に選ばれる", () => {
  const talk = talks.get("diner.potato")!;
  assert.equal(talk.endings.length, 1);
  const [{ id: other, weight }] = talk.endings;
  const rng = sequence(3);
  let picked = 0;
  for (let i = 0; i < 4000; i++)
    if (pickTalk([talk], [], rng).ending === other) picked++;
  const share = weight / (1 + weight);
  assert(Math.abs(picked / 4000 - share) < 0.04);
});

await test("前兆・成否告知・押し順・ベル・リプレイの上に日常の会話を出さない", (t) => {
  t.after(fixTalkDraw(0).restore);
  for (const [patch, role] of [
    [{}, "common"],
    [{}, "replay"],
    [{ boost: 9, boostView: "second" }, "miss"],
    [{ stamps: 3 }, "replay"],
    [{ mode: "extra", left: 6 }, "miss"],
    [{ mode: "cz", left: 6 }, "miss"],
  ] as const) {
    const s = daily(patch);
    assert(start(s, role, () => 0.98));
    assert.equal(s.spin?.talk, undefined, role + JSON.stringify(patch));
  }
  const park = daily({ since: 100 });
  assert(start(park, "", () => 0.98));
  assert.equal(park.spin?.talk, undefined);
  const entry = daily({ boost: 9, boostView: "second" });
  assert(start(entry, "miss", () => 0.98));
  // The room's own talk starts on the lever after its entrance.
  assert.equal(entry.spin?.talk, undefined);
});

await test("知らない会話・枝・別の場面の会話は表示だけを外し、遊技はそのまま続ける", (t) => {
  t.after(fixTalkDraw(0).restore);
  const s = daily();
  assert(start(s, "miss", () => 0.98));
  assert(s.spin?.talk);
  assert(stop(s, 1));
  for (const talk of [
    { id: "diner.unknown" },
    { id: "diner.potato", ending: "unknown" },
    { id: "store.gum" },
    { id: 4 },
    "diner.potato",
    null,
  ]) {
    const old = imported({ ...s, spin: { ...s.spin, talk } });
    assert.equal(old.spin?.talk, undefined);
    assert.deepEqual(old.spin?.stopped, [1]);
    assert.equal(old.coins, s.coins);
    assert.equal(playLine(old).text, "");
  }
  for (const history of [null, 4, { recent: 1, last: 2 }, { recent: [] }]) {
    const old = imported({ ...s, talks: history });
    assert.equal(old.talks, undefined);
    assert.deepEqual(old.spin?.talk, s.spin.talk);
  }
  const mixed = restoreGameState({
    ...structuredClone(s),
    talks: { recent: ["diner.unknown", "diner.potato"], last: 3 },
  });
  assert.deepEqual(mixed.talks, { recent: ["diner.potato"], last: 3 });
});
