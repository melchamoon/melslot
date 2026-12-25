import { test } from "node:test";
import assert from "node:assert/strict";
import { startDebug, stopDebug } from "../src/debug/draw.ts";
import { debugPreferences } from "../src/debug/preferences.ts";
import { describe } from "../src/debug/draw-plans.ts";
import { categories } from "../src/debug/draw-fields.ts";
import { initial } from "../src/engine/game.ts";
import { flags } from "../src/engine/rules.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { level } from "../src/engine/rush.ts";
import { performer, isMove, validStory } from "../src/engine/hold-story.ts";
import type { DebugPreferences } from "../src/debug/preferences.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";

function queued(force: Flag, input: Record<string, string> = {}) {
  const { plan, data } = describe(force, input);
  return debugPreferences({
    debug: { force, details: plan ? data : undefined },
  });
}
function restored(s: GameState, debug: DebugPreferences) {
  const saved = readTransfer(
    writeTransfer({ s, debug, sound: false, levels: {} }),
  );
  assert(saved.debug);
  return { s: saved.s, debug: saved.debug };
}
function complete(s: GameState, debug: DebugPreferences) {
  for (const i of [0, 1, 2])
    if (s.spin && !s.spin.stopped.includes(i)) assert(stopDebug(s, debug, i));
}
function setup(flag: Flag, config: Record<string, string> = {}) {
  const s = initial();
  const prefs = queued(flag, config);
  assert(startDebug(s, prefs, () => 0.97));
  assert(stopDebug(s, prefs, 2));
  const save = restored(s, prefs);
  complete(save.s, save.debug);
  return restored(save.s, save.debug).s;
}

await test("全フラグが一つの種類に属し、候補の変更だけで予約や抽選を確定しない", () => {
  const keys = Object.values(categories).flatMap(([, list]) => list);
  assert.deepEqual(keys.sort(), Object.keys(flags).sort());
  assert.deepEqual(categories.cherry[1], ["cherry", "middleCherry"]);
  for (const flag of keys) {
    const prefs = queued(flag);
    const s = initial();
    const { debug } = restored(s, prefs);
    assert.deepEqual(debug, prefs);
    assert(startDebug(s, debug, () => 0.97));
    assert.equal(debug.force, "");
    assert.equal(debug.details, undefined);
    assert.equal(s.forced, 1);
    const pause = restored(s, debug);
    complete(pause.s, pause.debug);
    assert.equal(pause.debug.inFlight, undefined);
    assert.equal(restored(pause.s, pause.debug).s.games, 1);
  }
});

await test("高確・練習・後半・3G楽曲は途中G、目盛り色と抽選結果を復元", () => {
  assert.equal(setup("boost", { boost: "17" }).boost, 17);
  const s = setup("retry16", {
    game: "14",
    hint: "3",
    prize: "high",
    track: "guitar",
    mark0: "1",
    mark1: "2",
    mark4: "3",
  });
  assert.equal(s.cue?.left, 3);
  assert.equal(s.cue?.prize, "high");
  assert.equal(s.cue?.course?.continued, "retry");
  assert.equal(s.cue?.course?.fixedTrack, "guitar");
  assert.equal(s.cue?.course?.nextHint, 3);
  assert.deepEqual(s.cue?.course?.marks, [1, 2, 0, 0, 3]);
  const song = setup("songDrum", { game: "16", songGame: "2", prize: "" });
  assert.equal(song.cue?.track, "drum");
  assert.equal(song.cue?.left, 2);
  assert.equal(song.cue?.prize, "");
  assert.equal(song.cue?.course?.target, 16);
  assert.equal(song.lastClip, "");
});
await test("高確の第3停止のあとを練習へにすると、どの開始位置でも次のレバーから前半の練習に入る", () => {
  for (const boostPhase of ["first", "second", "stage"]) {
    const s = setup("boost", { boostPhase, boostEnd: "practice" });
    assert.equal(s.cue?.left, 8);
    assert.equal(s.cue?.course?.target, 8);
    assert.deepEqual(s.cue?.course?.marks, []);
    assert.equal(s.boost, 0);
  }
  const { data } = describe("boost", {
    boostPhase: "miss",
    boostEnd: "practice",
  });
  assert.equal(data.boostEnd, undefined);
});

await test("公園のセリフを次のGに回すと、1G目は入るだけ。滞在の長さとゲーム数はそのまま続く", () => {
  for (const tone of ["red", "special"])
    for (const left of ["2", "17", "25", "32"]) {
      const prefs = queued("park", {
        gate: "101",
        left,
        destination: "cz",
        tone,
        line: "next",
      });
      const s = initial();
      assert(startDebug(s, prefs, () => 0.98));
      const first = s.spin!.park!;
      const { since } = s;
      assert.equal(first.tone, "normal");
      assert.equal(first.rare, undefined);
      assert.equal(prefs.force, "park");
      for (const reel of [0, 1, 2]) assert(stopDebug(s, prefs, reel));
      assert(startDebug(s, prefs, () => 0.98));
      const { park, role } = s.spin!;
      assert.equal(prefs.force, "");
      assert.equal(park?.tone, tone);
      assert.equal(role, tone === "red" ? "cherry" : "miss");
      assert.equal(park.total, first.total);
      assert.equal(park.left, first.left - 1);
      assert.deepEqual(park.cue, first.cue);
      assert.equal(s.since, since + 1);
    }
  // The last game has no other one to leave the line to.
  const last = describe("park", { left: "1", tone: "red", line: "next" });
  assert.equal(last.data.line, undefined);
  assert.equal(last.plan?.zone === "park" && last.plan.later, false);
});
await test("詳細CZのレバーで指定Gと成立役を確定。通常突入の選択も可能", () => {
  const s = initial();
  const config = queued("high", {
    game: "6",
    result: "now",
    role: "cherry",
  });
  assert(startDebug(s, config, () => 0.97));
  assert.equal(s.mode, "cz");
  assert(s.high);
  assert.equal(s.left, 3);
  assert.equal(s.spin?.event, "pass");
  assert.equal(s.spin?.role, "cherry");
  assert.deepEqual(s.spin?.signal, { kind: "high" });
  assert.deepEqual(restored(s, config).s.spin, s.spin);
  complete(s, config);
  assert.equal(s.mode, "bonus");
  assert.equal(s.bonusType, "opening");
  assert.equal(s.left, 100);
  const regular = debugPreferences({ debug: { force: "high" } });
  const t = initial();
  assert(startDebug(t, regular));
  assert.equal(t.mode, "normal");
  complete(t, regular);
  assert.equal(t.mode, "cz");
  assert.equal(t.left, 8);
  assert(t.high);
  const upper = initial();
  assert(
    startDebug(
      upper,
      queued("extra", { part: "2", game: "8", result: "miss" }),
      () => 0.97,
    ),
  );
  assert.equal(upper.left, 1);
  assert.equal(upper.run?.part, 2);
});
await test("CZの詳細予約にランプと告知音の設定を出さない", () => {
  for (const kind of ["cz", "high", "extra"] as const) {
    const { fields, data } = describe(kind, {
      game: "3",
      result: "now",
      role: "bell",
      timing: "third",
      chime: "on",
    });
    for (const key of ["timing", "chime"]) {
      assert(!fields.some((field) => field.id === key));
      assert(!(key in data));
    }
  }
});
await test("CZは当該Gの第3停止で移行。再挑戦・延長終了・最終突破を個別に選べる", () => {
  for (const kind of ["cz", "high", "extra"] as const) {
    const upper = kind === "extra";
    const length = 8;
    const progress = setup(kind, { game: "1", result: "miss" });
    assert.equal(progress.mode, upper ? "extra" : "cz");
    assert.equal(progress.left, length - 1);
    {
      const win = setup(kind, { game: "2", result: "now" });
      assert.equal(win.mode, upper ? "rush" : "bonus");
      if (upper) assert(win.upper);
      else {
        assert.equal(win.bonusType, "opening");
        assert.equal(win.left, 100);
      }
    }
    const lose = setup(kind, { result: "fail", game: "2" });
    assert.equal(lose.mode, "normal");
  }
});
await test("残高不足や回転途中は予約を消費せず、次回予約と適用中のST詳細を別に復元", () => {
  const s = initial();
  const prefs = queued("top", {
    track: "guitar",
    phase: "st",
    left: "7",
    points: "990",
    stLamp3: "2",
    doubleNext: "on",
  });
  s.coins = 1;
  assert.equal(startDebug(s, prefs), false);
  assert.equal(prefs.force, "top");
  s.coins = 500;
  assert(startDebug(s, prefs, () => 0.97));
  assert(stopDebug(s, prefs, 1));
  prefs.force = "boost";
  prefs.details = queued("boost", { boost: "25" }).details;
  assert.equal(startDebug(s, prefs), false);
  const saved = restored(s, prefs);
  complete(saved.s, saved.debug);
  assert.equal(saved.s.mode, "rush");
  assert.equal(saved.s.verdict, null);
  assert.equal(saved.s.phase, "st");
  assert.equal(saved.s.track, "guitar");
  assert.equal(saved.s.points, 990);
  assert(saved.s.doubleNext);
  assert.deepEqual(
    [0, 1, 2, 3].map((i) => level(saved.s, i)),
    [1, 2, 2, 2],
  );
  assert.equal(saved.s.left, 7);
  assert.equal(saved.debug.force, "boost");
  assert(startDebug(saved.s, saved.debug));
  complete(saved.s, saved.debug);
  assert.equal(saved.s.boost, 25);
  assert.equal(saved.s.forced, 2);
  assert.equal(saved.debug.force, "");
  assert.equal(saved.debug.inFlight, undefined);
});
await test("ストーリーとボーナス残数、PUSH通常継続、特化途中からの開始に対応", () => {
  const hold = setup("hold", {
    rank: "top",
    hold: "judge",
    part: "2",
    move: "5",
    holdPeak: "3",
    holdTotal: "3",
    holdLeft: "1",
  });
  assert.equal(hold.upper, true);
  assert.equal(hold.phase, "main");
  assert.deepEqual(hold.hold, {
    right: { floor: "double" },
    left: 1,
    part: 2,
    story: "answer",
    move: 5,
    peak: 3,
    total: 3, // 青 → 緑 → 必殺技。同色のチャージは省く。
  });
  const legend = setup("legend", { left: "4" });
  assert.equal(legend.left, 4);
  assert.equal(legend.mode, "legend");
});
await test("改変された設定・形式違いの値は復元せず、設定が別の種類に混ざらない", () => {
  const valid = queued("boost", { boost: "7" });
  for (const details of [
    { boost: 7 },
    { boost: "0" },
    { boost: "33" },
    { boost: "<img>" },
    [],
    {},
  ]) {
    const prefs = debugPreferences({ debug: { ...valid, details } });
    assert.equal(prefs.details, undefined);
  }
  assert.equal(
    debugPreferences({
      debug: { force: "middleCherry", details: valid.details },
    }).details,
    undefined,
  );
  assert.equal(
    debugPreferences({
      debug: { inFlight: { flag: "__proto__", details: {} } },
    }).inFlight,
    undefined,
  );
});

await test("後半へ直接入る両経路で前半7色と白い区切りを保持し、後半・課題曲の目盛りと混在しない", () => {
  const colors = ["3", "1", "0", "2", "1", "2", "3"];
  const fields = Object.fromEntries(
    colors.map((value, i) => ["markFirst" + i, value]),
  );
  for (const route of ["skip", "retry"]) {
    for (const game of [9, 12, 16]) {
      const details = {
        ...fields,
        route,
        game: String(game),
        mark0: "1",
        mark6: "2",
      };
      const practice = setup("practice16", details).cue?.course;
      assert.deepEqual(practice?.previous, [3, 1, 0, 2, 1, 2, 3, 0]);
      assert.equal(practice?.continued, route);
      assert.deepEqual(
        practice?.marks,
        [1, 0, 0, 0, 0, 0, 2].slice(0, game - 9),
      );
    }
    const song = setup("songGuitar", {
      ...fields,
      route,
      game: "16",
      songGame: "2",
      mark0: "2",
      mark6: "1",
    }).cue;
    assert.equal(song?.left, 2);
    assert.deepEqual(song?.course?.previous, [3, 1, 0, 2, 1, 2, 3, 0]);
    assert.deepEqual(song?.course?.marks, [2, 0, 0, 0, 0, 0, 1, 0]);
    assert.equal(song?.course?.continued, route);
  }
  const early = setup("practice8", { ...fields, game: "6", mark0: "3" });
  assert.equal(early.cue?.course?.previous, undefined);
  assert.deepEqual(early.cue?.course?.marks, [3, 0, 0, 0, 0]);
});

await test("前半が白の予約を復元し、改変された色や欠けた前半は受理しない", () => {
  const prefs = queued("retry16", { game: "15", hint: "2", mark5: "3" });
  const original = prefs.details!;
  const saved = restored(initial(), prefs);
  assert.deepEqual(saved.debug.details, original);
  assert(startDebug(saved.s, saved.debug));
  complete(saved.s, saved.debug);
  const course = saved.s.cue?.course;
  assert.deepEqual(course?.previous, [0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(course?.marks[5], 3);
  assert.equal(course?.nextHint, 2);
  for (const value of ["9", "", undefined]) {
    const debug = { ...prefs, details: { ...original, markFirst4: value } };
    assert.equal(debugPreferences({ debug }).details, undefined);
  }
});

for (const [phase, left] of [
  ["intro", 20],
  ["main", 50],
  ["st", 10],
] as const) {
  await test(phase + "は通常技8種に応じたチャージ長で予約・復元", () => {
    for (let move = 1; move <= 8; move++)
      for (const total of [move <= 2 ? 2 : move <= 5 ? 3 : 4])
        for (const hold of ["judge", "", "overturn"]) {
          assert(isMove(move));
          const s = setup("hold", {
            phase,
            hold,
            move: String(move),
            holdTotal: String(total),
            holdLeft: String(total - 1),
            holdPeak: String(total === 2 ? 1 : total),
          });
          assert.equal(s.left, left);
          assert(s.hold && validStory(s.hold));
          assert.equal(s.hold.story, performer(move));
          assert.equal(s.hold.total, total);
          assert.equal(s.hold.left, total - 1);
          assert.equal(s.hold.move, move);
          assert.equal(s.hold.peak, total === 2 ? 1 : total);
          assert.equal(!!s.hold.right, hold === "judge" || hold === "overturn");
          assert.equal(!!s.hold.revival, hold === "overturn");
        }
  });
}
await test("Vは初回成功限定。復活以外ではアルティメットユニゾンを指定できない", () => {
  for (const hold of ["judge", "", "overturn"]) {
    const h = setup("hold", {
      hold,
      holdV: "on",
      move: "9",
      holdPeak: "5",
    }).hold!;
    assert.notEqual(h.move, 9);
    assert.equal(!!h.guaranteed, hold === "judge");
    assert(h.total);
    assert.equal(h.peak, h.total === 2 ? 1 : h.total);
  }
});
await test("ST途中からの予約は飛ばした突入の動画と告知を残さず、プロローグからは当選画面を出す", () => {
  for (const phase of ["intro", "main", "st"]) {
    const s = setup("at", { phase, hold: "none" });
    assert.equal(s.mode, "rush");
    assert.equal(s.verdict, null);
    assert.equal(s.lastClip, "");
    assert.equal(s.message, "");
  }
  const opening = setup("at", { phase: "opening" });
  assert.equal(opening.bonusType, "opening");
  assert(opening.verdict?.won);
  assert.equal(opening.verdict.clip, "live");
  assert.equal(opening.lastClip, "live");
});

await test("練習フォームの目盛りは保存用のキーが変わっても元のゲーム番号の色を保つ", () => {
  const front = describe("practice16", { game: "8", mark0: "3" });
  const colors = new Map(
    front.fields.flatMap(({ mark, value }) =>
      mark ? [[mark.game, value] as const] : [],
    ),
  );
  const back = describe("practice16", { ...front.data, game: "16" }, colors);
  assert.equal(back.data.markFirst0, "3");
  assert.equal(back.data.mark0, "0");
  assert.deepEqual(back.fields.find((field) => field.id === "mark0")?.mark, {
    game: 9,
    block: "later",
  });
});
