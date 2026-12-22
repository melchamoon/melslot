import { talkArt, talkBeat } from "../src/talks.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {
  completeDaily,
  isDailyPlace,
  enterDaily,
  newDaily,
  outingLever,
} from "../src/daily-stage.ts";
import { placeTalk, startTalk } from "../src/debug/talk-stage.ts";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import {
  newOuting,
  ids,
  pictures,
  nextOuting,
  type Outing,
  outingLength,
  restoreOuting,
} from "../src/outing.ts";
import { restoreGameState } from "../src/save-state.ts";
import { screenPlace } from "../src/story.ts";
import { fixTalkDraw } from "./support.ts";

const fallback = {
  art: "street",
  next: ["window", "bench"],
  remaining: 12,
} as const;
function seat(remaining: number, outing: Partial<Outing> = {}) {
  const s = initial({
    place: "outing",
    remaining,
    pending: false,
    outing: {
      art: "street",
      next: ["bench", "window"],
      remaining: 0,
      ...outing,
    },
  });
  // Far from every public checkpoint, and past the park at the first game.
  s.since = s.games = 160;
  return s;
}
function lever(s: GameState, flag: Flag | "" = "miss") {
  assert(start(s, flag, () => 0.98));
}
function finish(s: GameState) {
  for (const i of [0, 1, 2]) assert(stop(s, i));
}
const art = (s: GameState) => s.daily.outing?.art;
// Fix the pictures' own draw: first picture, order of the rest, length.
function fixOutingDraw(...rolls: [number, number, number]) {
  const random = crypto.getRandomValues.bind(crypto);
  let draws = 0;
  crypto.getRandomValues = (values) => {
    if (!(values instanceof Uint32Array) || values.length !== 3)
      return random(values);
    draws++;
    values.set(rolls.map((roll) => Math.floor(roll * 2 ** 32)));
    return values;
  };
  return {
    draws: () => draws,
    restore: () => {
      crypto.getRandomValues = random;
    },
  };
}

await test("初回は3枚から均等、残り2枚の順番と8〜16Gを独立に選ぶ", () => {
  const seen = new Set<string>();
  for (const first of [0, 1, 2])
    for (const order of [0.2, 0.8]) {
      const rolls = [(first + 0.5) / 3, order, 0.5];
      const outing = newOuting(() => rolls.shift()!);
      seen.add([outing.art, ...outing.next].join());
      assert.equal(outing.remaining, 12);
    }
  assert.equal(seen.size, 6);
  const lengths = Array.from({ length: 9 }, (_, i) =>
    outingLength((i + 0.5) / 9),
  );
  assert.deepEqual(lengths, [8, 9, 10, 11, 12, 13, 14, 15, 16]);
  assert.equal(outingLength(0), 8);
  assert.equal(outingLength(1 - 2 ** -32), 16);
});

await test("一巡で3枚を一度ずつ見せ、次の一巡は直前の絵以外の2枚から始める", () => {
  for (const [a, b] of [
    [0.1, 0.1],
    [0.4, 0.9],
    [0.9, 0.4],
  ]) {
    const rolls = [a, b, 0.5];
    let i = 0;
    const rng = () => rolls[i++ % 3];
    let outing = newOuting(rng);
    let previous: string | undefined;
    for (let round = 0; round < 6; round++) {
      const shown: string[] = [];
      for (let k = 0; k < 3; k++) {
        assert.notEqual(outing.art, previous);
        previous = outing.art;
        shown.push(outing.art);
        outing = nextOuting(outing, rng);
      }
      assert.equal(new Set(shown).size, 3);
    }
  }
  const last: Outing = { art: "window", next: [], remaining: 0 };
  const starts = [0, 0.4999, 0.5, 0.9999].map(
    (r) => nextOuting(last, () => r).art,
  );
  assert.deepEqual(starts, ["street", "street", "bench", "bench"]);
});

await test("抽選した8G・16Gを完了した次のレバーで一度だけ切り替える", (t) => {
  t.after(fixTalkDraw(0.99).restore);
  for (const [roll, length] of [
    [0, 8],
    [0.9999, 16],
  ] as const) {
    const draw = fixOutingDraw(0, 0, roll);
    let s = seat(56, { remaining: 0 });
    lever(s);
    assert.equal(art(s), "bench");
    assert.deepEqual(s.daily.outing, {
      art: "bench",
      next: ["window"],
      remaining: length,
    });
    for (let g = 1; g <= length; g++) {
      if (g > 1) lever(s);
      delete s.spin!.talk;
      assert.equal(art(s), "bench");
      // An unfinished spin and a reload never count a game twice.
      assert(stop(s, 0));
      s = restoreGameState(structuredClone(s));
      assert.equal(s.daily.outing?.remaining, length - g + 1);
      assert(stop(s, 1));
      assert(stop(s, 2));
      assert.equal(s.daily.outing?.remaining, length - g);
      assert(s.replay || maxBet(s));
      assert.equal(art(s), "bench");
      // Keep the lucky silence of this test away from the 14-game limit.
      s.talks = { recent: [], last: s.games };
    }
    assert.equal(draw.draws(), 1);
    lever(s);
    assert.equal(art(s), "window");
    assert.equal(draw.draws(), 2);
    assert.deepEqual(
      restoreGameState(structuredClone(s)).daily,
      s.daily,
      "復元で引き直さない",
    );
    assert.equal(draw.draws(), 2);
    draw.restore();
  }
});

await test("指示書の40Gの例を同じG数で再現する", () => {
  const s = seat(40, { next: ["bench", "window"], remaining: 11 });
  const lengths = [13, 10, 12];
  const changes: [number, string | undefined][] = [];
  for (let game = 1; game <= 40; game++) {
    const before = art(s);
    s.since = 160;
    s.talks = { recent: [], last: s.games };
    const draw = fixOutingDraw(
      0,
      0,
      ((lengths[changes.length] ?? 12) - 7.5) / 9,
    );
    lever(s);
    draw.restore();
    if (art(s) !== before) changes.push([game, art(s)]);
    finish(s);
  }
  assert.deepEqual(changes, [
    [12, "bench"],
    [25, "window"],
    [35, "street"],
  ]);
  assert(s.daily.pending);
  assert.equal(s.daily.outing?.remaining, 6);
});

await test("残り6Gなら切り替え、5G以下と場所の切替待ちでは絵を保つ", () => {
  for (const [remaining, turned] of [
    [6, true],
    [5, false],
    [1, false],
  ] as const) {
    const s = seat(remaining);
    s.talks = { recent: [], last: s.games };
    lever(s);
    assert.equal(art(s), turned ? "bench" : "street");
  }
  // Six games left, postponed once. Five are too few for another try.
  const late = seat(6);
  late.talks = { recent: [], last: late.games };
  lever(late);
  late.daily.outing = {
    art: "street",
    next: ["bench", "window"],
    remaining: 0,
  };
  finish(late);
  for (let i = 0; i < 5; i++) {
    late.talks = { recent: [], last: late.games };
    late.since = 160;
    lever(late);
    assert.equal(art(late), "street");
    finish(late);
  }
  assert(late.daily.pending);
  // A public checkpoint holds the place, and its picture with it.
  for (let i = 0; i < 3; i++) {
    late.talks = { recent: [], last: late.games };
    late.since = 290 + i;
    lever(late);
    assert.equal(screenPlace(late), "outing");
    assert.equal(art(late), "street");
    assert.equal(late.daily.outing?.remaining, 0);
    finish(late);
  }
});

await test("会話のあるGは延期し、返答が消える次の静かなGで切り替える", () => {
  const talk = fixTalkDraw(0);
  const s = seat(40);
  s.talks = undefined;
  lever(s);
  assert(s.spin?.talk);
  assert(!outingLever(s));
  assert.equal(art(s), "street");
  assert.deepEqual(s.daily.outing?.next, ["bench", "window"]);
  finish(s);
  assert.equal(s.daily.remaining, 39);
  assert.equal(s.daily.outing?.remaining, 0);
  talk.restore();
  // A forced draw stays out of the history, so note the talk by hand.
  s.talks = { recent: [], last: s.games - 1 };
  lever(s);
  assert(!s.spin?.talk);
  assert.equal(art(s), "bench");
});

await test("レア役・誘い・見送りでは絵もGも動かさず、日常に戻って再開する", () => {
  for (const remaining of [0, 5]) {
    const s = seat(30, { remaining });
    for (const flag of ["cherry", "miss", "miss"] as const) {
      const before = structuredClone(s.daily);
      lever(s, flag);
      finish(s);
      assert.equal(screenPlace(s), "outing");
      // The rare role belongs to the invitation as soon as it lands.
      assert.deepEqual(s.daily.outing, before.outing);
      assert.equal(s.daily.remaining, before.remaining);
    }
    s.talks = { recent: [], last: s.games };
    lever(s);
    assert.equal(art(s), remaining ? "street" : "bench");
    finish(s);
    assert.equal(s.daily.remaining, 29);
    if (remaining) assert.equal(s.daily.outing?.remaining, 4);
  }
});

await test("特別な場面では延期し、離れて戻れば新しい一巡から始める", () => {
  const s = seat(30);
  s.talks = { recent: [], last: s.games };
  lever(s, "practice8");
  assert.equal(art(s), "street", "第3停止の告知があるG");
  const away = seat(30, { art: "bench", next: [], remaining: 3 });
  away.since = 100;
  away.daily.place = "outing";
  assert(start(away, "", () => 0.98));
  assert.equal(screenPlace(away), "night-park");
  assert(away.daily.returnPending);
  assert.equal(away.daily.outing?.remaining, 3);
  completeDaily(away);
  assert.equal(away.daily.outing?.remaining, 3);
  // Nine other places come first, so another outing is always a new visit.
  assert.notEqual(newDaily("outing", () => 0.9999).place, "outing");
  const again = newDaily(undefined, () => 0.9999);
  assert.equal(again.place, "outing");
  assert.equal(again.outing?.next.length, 2);
  assert.equal(newDaily(undefined, () => 0).outing?.next.length, 2);
  for (const pick of ["street", "window", "bench"] as const)
    assert.equal(enterDaily("outing", pick).outing?.art, pick);
});

await test("旧データと壊れた絵の状態だけを初期化し、場所・残りG・遊技を保つ", () => {
  const s = seat(23, { art: "window", next: ["bench"], remaining: 7 });
  lever(s, "bell");
  assert(stop(s, 1));
  const whole = restoreGameState(structuredClone(s));
  assert.deepEqual(whole.daily, s.daily);
  for (const broken of [
    undefined,
    null,
    "window",
    { ...s.daily.outing, art: "night" },
    { ...s.daily.outing, next: ["window"] },
    { ...s.daily.outing, next: ["bench", "bench"] },
    { ...s.daily.outing, next: ["roof"] },
    { ...s.daily.outing, next: undefined },
    { ...s.daily.outing, remaining: 17 },
    { ...s.daily.outing, remaining: -1 },
    { ...s.daily.outing, remaining: 1.5 },
    { ...s.daily.outing, remaining: "8" },
  ]) {
    const saved = structuredClone(s);
    if (broken === undefined) delete saved.daily.outing;
    else Reflect.set(saved.daily, "outing", broken);
    const restored = restoreGameState(saved);
    assert.deepEqual(restored.daily.outing, fallback);
    assert.deepEqual(
      { ...restored, daily: { ...restored.daily, outing: undefined } },
      { ...s, daily: { ...s.daily, outing: undefined } },
    );
  }
  // Another place never carries a picture of the outing.
  const walk = initial({ place: "walk", remaining: 9, pending: false });
  Reflect.set(walk.daily, "outing", fallback);
  assert.deepEqual(restoreGameState(walk).daily.outing, {
    art: "town",
    next: ["bridge", "sunset"],
    remaining: 12,
  });
  assert.deepEqual(restoreOuting({ ...fallback, extra: 1 }), fallback);
});

await test("絵の切替は遊技の乱数・役・滞在・次の場所を変えない", (t) => {
  t.after(fixTalkDraw(0.99).restore);
  const run = (outing: Partial<Outing>) => {
    let seed = 20261222;
    let draws = 0;
    const rng = () => {
      draws++;
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return (seed >>> 0) / 2 ** 32;
    };
    const s = seat(56, outing);
    const log: unknown[] = [];
    let turns = 0;
    for (let i = 0; i < 80; i++) {
      const before = art(s);
      assert(start(s, "", rng));
      if (s.daily.place === "outing" && art(s) !== before) turns++;
      const { role, event, centers } = s.spin!;
      const { remaining, pending } = s.daily;
      log.push([role, event, centers, remaining, pending, screenPlace(s)]);
      finish(s);
      log.push([s.coins, s.since, s.boost, s.mode]);
      if (s.daily.returnPending || s.daily.pending) break;
    }
    return { log, draws, turns };
  };
  const quick = run({ remaining: 0 });
  const slow = run({ remaining: 16 });
  assert(quick.turns > 0);
  assert.notEqual(quick.turns, 0);
  assert.deepEqual(quick.log, slow.log);
  assert.equal(quick.draws, slow.draws);
});

await test("デバッグの会話予約は表示中の絵と切替待ちを引き継ぎ、会話の後で替える", () => {
  const own = seat(30, { remaining: 0 });
  for (const id of ["outing.selfie", "outing.rare.flyer"]) {
    const s = initial();
    placeTalk(s, id, own.daily);
    assert.deepEqual(s.daily, own.daily);
    assert.notEqual(s.daily, own.daily);
  }
  const s = initial();
  s.games = 10;
  placeTalk(s, "outing.selfie", own.daily);
  s.since = 160;
  // Even when the ordinary draw stays silent, the forced talk comes first.
  s.talks = { recent: [], last: s.games - 1 };
  assert(startTalk(s, { id: "outing.selfie" }, () => 0.98));
  assert.equal(s.spin?.talk?.id, "outing.selfie");
  assert.deepEqual(s.daily.outing, own.daily.outing);
  finish(s);
  s.talks = { recent: [], last: s.games };
  lever(s);
  assert.equal(art(s), "bench");
  const elsewhere = initial();
  placeTalk(elsewhere, "diner.potato", own.daily);
  assert.equal(elsewhere.daily.place, "diner");
  assert.equal(elsewhere.daily.outing?.next.length, 2);
});

await test("日常全地点で6通りの入場順を使い切り、境界で同じ絵を続けない", () => {
  const known = new Set<string>();
  for (const place of Object.keys(pictures).filter(isDailyPlace)) {
    const arts = ids(place);
    for (const id of arts) {
      assert(!known.has(id));
      known.add(id);
    }
    const orders = new Set<string>();
    for (const first of [0.1, 0.5, 0.9])
      for (const second of [0, 0.8]) {
        const rolls = [first, second, 0];
        let state = newOuting(() => rolls.shift()!, undefined, place);
        assert.equal(state.remaining, 8);
        orders.add([state.art, ...state.next].join());
        for (const id of state.next) {
          state = nextOuting(state, () => 0.99, place);
          assert.equal(state.art, id);
          assert.equal(state.remaining, 16);
        }
        assert.deepEqual(state.next, []);
        for (const r of [0, 0.99]) {
          const round = nextOuting(state, () => r, place);
          assert.notEqual(round.art, state.art);
          assert.deepEqual(new Set([round.art, ...round.next]), new Set(arts));
        }
      }
    assert.equal(orders.size, 6);
  }
});
await test("日常全地点で切替待ちの復元、5Gと6G、別の場所の絵と重複の修復", () => {
  for (const place of Object.keys(pictures).filter(isDailyPlace)) {
    const [a, b, c] = ids(place);
    const expectedArt = { art: a, next: [b, c], remaining: 12 };
    for (const broken of [
      undefined,
      { art: place === "outing" ? "gate" : "street", next: [], remaining: 0 },
      { art: b, next: [a, a], remaining: 4 },
      { art: c, next: [b], remaining: -1 },
    ]) {
      assert.deepEqual(restoreOuting(broken, place), expectedArt);
    }
    for (const remaining of [5, 6]) {
      const s = initial({
        place,
        remaining,
        pending: false,
        outing: { art: c, next: [b], remaining: 0 },
      });
      s.games = s.since = 160;
      s.talks = { last: 160, recent: [] };
      s.scenery = { place, alt: place === "river" || place === "duo" };
      const resumed = restoreGameState(structuredClone(s));
      assert.deepEqual(resumed.daily, s.daily);
      lever(resumed);
      assert.equal(art(resumed), remaining === 6 ? b : c);
      assert.deepEqual(resumed.scenery, s.scenery);
    }
  }
});

await test("連作の最後の専用絵は該当する別オチだけで先読みする", () => {
  for (const [id, other, ending, last] of [
    ["walk.white-line", "bridge", "shoes", "walk-line-3"],
    ["instruments.price", "dream", "coins", "instruments-coins"],
    ["river.pigeons", "encore", "front-row", "river-cat"],
  ]) {
    const base = talkArt({ id });
    assert.ok(base.length);
    assert(!base.includes(last));
    assert.deepEqual(talkArt({ id, ending: other }), base);
    assert.deepEqual(talkArt({ id, ending }), [...base, last]);
    for (const stops of [0, 1, 2])
      assert.notEqual(talkBeat({ id, ending }, stops)?.art, last);
    assert.equal(talkBeat({ id, ending }, 3)?.art, last);
  }
});

await test("同じ場所の会話は移動待ちのときも背景の順番と0Gを引き継ぐ", () => {
  const s = initial();
  const previous = enterDaily("river", "water");
  previous.pending = true;
  previous.remaining = 0;
  previous.outing!.remaining = 0;
  placeTalk(s, "river.pigeons", previous);
  assert.deepEqual(s.daily.outing, previous.outing);
  assert(!s.daily.pending);
  assert(
    startTalk(s, { id: "river.pigeons", ending: "front-row" }, () => 0.98),
  );
  assert.deepEqual(s.daily.outing, previous.outing);
});
