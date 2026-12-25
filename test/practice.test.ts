import assert from "node:assert/strict";
import test from "node:test";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import {
  inPractice,
  practiceDisplay,
  practiceChange,
  highRoll,
  validCue,
  practiceTotal,
  cheers,
  cheerSpeaker,
  hintColors,
  practiceFlags,
} from "../src/engine/practice.ts";
import { expressionFor } from "../src/expression.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { applyPracticeDetails } from "../src/debug/practice.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { playLine } from "../src/play-lines.ts";
import { restoreGameState } from "../src/save-state.ts";
import { snapshot } from "./support.ts";

function restore(s: GameState) {
  return readTransfer(writeTransfer(snapshot(s))).s;
}
function finish(s: GameState) {
  assert(s.spin);
  for (const n of [0, 2, 1]) assert(stop(s, n));
}
function spin(s: GameState, flag: Flag, r = 0.99) {
  assert(start(s, flag, () => r));
  finish(s);
}
function play(s: GameState, count: number) {
  for (let i = 0; i < count; i++) spin(s, "miss");
}

await test("750Gは必ず練習。特訓場とスタンプが重なっても当選を失わず、練習中は再抽選しない", () => {
  {
    const g = 750;
    const s = initial();
    s.ceiling = 850;
    s.since = g - 1;
    spin(s, "miss");
    assert.equal(restore(s).cue?.prize, "");
    assert.equal(s.cue?.course?.target, 8);
    assert.equal(s.cue?.left, 8);
    s.since = g - 1;
    spin(s, "miss", 0.1);
    assert.equal(s.cue?.prize, "");
    assert.equal(s.cue?.left, 7);
  }
  const s = initial();
  s.since = 749;
  s.stamps = 11;
  s.boost = 1;
  spin(s, "replay", 0.1);
  assert.equal(s.cue?.prize, "cz");
  assert.equal(s.stamps, null);
  assert.equal(s.boost, 0);
});
await test("高確は残り1Gまで小役抽選。弱役は練習だけ、強役は33%で当選。練習中はマスの色で抽選", () => {
  assert.equal(
    highRoll("strong", () => 0.32),
    true,
  );
  assert.equal(
    highRoll("strong", () => 0.33),
    false,
  );
  for (const role of ["cherry", "chance", "melon"] as const) {
    assert.equal(
      highRoll(role, () => 0.625),
      null,
    );
    assert.equal(
      highRoll(role, () => 0.1),
      false,
    );
    const s = initial();
    s.boost = 1;
    spin(s, role, 0.1);
    assert.equal(s.cue?.prize, "");
    assert.equal(s.boost, 0);
    spin(s, "fail16");
    // 0.1 lights green and is below the adjusted green win rate.
    spin(s, role, 0.1);
    assert.equal(s.cue?.course?.marks.at(-1), 2);
    assert.equal(s.cue?.prize, "cz");
    // A later lamp never upgrades a won practice.
    spin(s, "strong", 0.01);
    assert.equal(s.cue?.course?.marks.at(-1), 3);
    assert.equal(s.cue?.prize, "cz");
  }
  const s = initial();
  spin(s, "strong");
  assert.equal(s.cue?.prize, "");
  assert.equal(s.boost, 0);
  play(s, 32);
  assert.equal(s.cue, null);
  spin(s, "melon", 0.9);
  assert.equal(s.cue, null);
});
await test("各Gのレバー時点で結果を保持。連打・第1・第2停止・復元で引き直さず、曲は開始時だけ再生", () => {
  let s = initial();
  spin(s, "practice8");
  for (let n = 1; n <= 11; n++) {
    const old = structuredClone(s.cue);
    assert(start(s, "miss", () => 0.99));
    const next = structuredClone(s.spin?.cue);
    for (const i of [1, 0]) {
      assert(stop(s, i));
      assert(!stop(s, i));
      assert(
        !start(s, "strong", () => {
          throw Error("二重抽選");
        }),
      );
      s = restore(s);
      assert.deepEqual(s.cue, old);
      assert.deepEqual(s.spin?.cue, next);
    }
    assert(stop(s, 2));
    assert.deepEqual(s.cue, next);
    if (n < 8) assert.equal(s.cue?.course?.marks.length, n);
    if (n === 8) {
      assert.equal(s.cue?.left, 3);
      assert.equal(s.cue?.course?.marks[7], 0);
      assert.equal(s.lastClip, "duo");
    }
    if (n === 9 || n === 10) assert.equal(s.lastClip, "");
  }
  assert.equal(s.mode, "cz");
  assert.match(s.message, /CLEAR/);
});
await test("8G通過と1曲目失敗からの続行の区別を、16Gの最後まで保存", () => {
  for (const flag of ["practice16", "fail16", "retry16"] as const) {
    let s = initial();
    spin(s, flag);
    for (const hint of ["practiceBlue", "fullCombo", "excellent"] as const)
      spin(s, hint);
    spin(s, "miss", 0.1);
    assert.deepEqual(s.cue?.course?.marks, [1, 2, 3, 0]);
    play(s, 4);
    if (flag === "retry16") {
      assert(s.cue && !inPractice(s.cue));
      assert.equal(s.cue.left, 3);
      play(s, 3);
    }
    s = restore(s);
    const stage = s.cue?.course;
    assert.equal(stage?.target, 16);
    assert.equal(stage?.continued, flag === "retry16" ? "retry" : "skip");
    assert.deepEqual(stage?.previous?.slice(0, 4), [1, 2, 3, 0]);
    assert.equal(stage?.previous?.length, 8);
    assert.deepEqual(stage?.marks, []);
    play(s, 8);
    assert.equal(s.cue?.left, 3);
    assert.equal(s.cue?.course?.marks.length, 8);
    play(s, 3);
    assert.equal(s.mode, flag === "fail16" ? "normal" : "cz");
    if (flag === "fail16") assert.match(s.message, /^もう一歩…/);
    assert.equal(s.cue, null);
  }
});
await test("試行集計は2段を通算。8Gの失敗経由でも前半から最終当落を示唆", () => {
  for (const win of [false, true]) {
    let s = initial();
    spin(s, "retry16");
    assert(s.cue);
    if (!win) s.cue.prize = "";
    // A replay at 0.9 lights green and misses the draw.
    for (let i = 0; i < 8; i++) spin(s, "replay", 0.9);
    const first = [...Array<2>(7).fill(2), 0];
    assert.deepEqual(s.cue?.course?.marks, first);
    // The first song still follows the losing distribution on a retry.
    assert.equal(s.cue?.track, "guitar");
    play(s, 3);
    s = restore(s);
    assert.deepEqual(s.cue?.course?.previous, first);
    assert(start(s, "strong", () => 0.1));
    assert(stop(s, 1));
    s = restore(s);
    assert.deepEqual(s.cue?.course?.marks, []);
    assert.deepEqual(s.spin?.cue?.course?.previous, first);
    assert(stop(s, 0));
    assert(stop(s, 2));
    // A low draw wins on red. A won practice stays a regular session.
    assert.equal(s.cue?.prize, "cz");
    assert.deepEqual(s.cue?.course?.previous, first);
    spin(s, "excellent");
    play(s, 6);
    const stage = restore(s).cue?.course;
    assert(stage);
    assert.deepEqual(stage.previous, first);
    assert.equal(stage.marks[7], 0);
    assert.deepEqual(practiceTotal(stage.marks, stage.previous), {
      count: 9,
      peak: 3,
    });
  }
});
await test("検証ツールは2段の消化済みの色だけを数える。前半の最強色と未消化枠を維持", () => {
  assert.deepEqual(practiceTotal([]), { count: 0, peak: 0 });
  assert.deepEqual(practiceTotal([1, 2], [3, 0, 0, 0, 0, 0, 0, 0]), {
    count: 3,
    peak: 3,
  });
  assert.deepEqual(practiceTotal([0, 1, 0], [0, 0, 0, 0, 0, 0, 0, 0]), {
    count: 1,
    peak: 1,
  });
  assert.deepEqual(
    practiceTotal([3, 3, 3, 3, 3, 3, 3, 0], [2, 2, 2, 2, 2, 2, 2, 0]),
    { count: 14, peak: 3 },
  );
});
await test("曲ごとの3Gは各停止で異なる会話。字幕を切っても選曲・成否は変わらない", () => {
  const lines = new Set<string>();
  for (const flag of ["songDrum", "songGuitar", "songDuo"] as const) {
    const s = initial();
    spin(s, flag);
    for (let n = 0; n < 3; n++) {
      assert(start(s, "miss", () => 0.99));
      const a = playLine(s);
      assert(a.speaker);
      assert(stop(s, 1));
      assert.deepEqual(playLine(s), a);
      assert(stop(s, 0));
      const b = playLine(s);
      assert(b.speaker);
      assert.notEqual(a.speaker, b.speaker);
      lines.add(a.text);
      lines.add(b.text);
      assert.deepEqual(playLine(restore(s)), b);
      assert(stop(s, 2));
    }
    assert.equal(s.mode, "cz");
  }
  assert.equal(lines.size, 18);
});
await test("当落や進行と矛盾する履歴、8G目の色、曲の予約を拒否。デバッグの3G楽曲は復元可能", () => {
  const cue = { prize: "", track: "duo", left: 3 } as const;
  assert(validCue(cue));
  const stage = { target: 8, route: "short", marks: [1, 2, 3, 1, 0] } as const;
  for (const bad of [
    { ...stage, marks: [0, 1, 2, 3, 4] },
    { ...stage, marks: [0, 1, 2, 3] },
    { ...stage, marks: [0, 1, 2, 3, 0, 0, 0, 1] },
    { ...stage, route: "skip", marks: [0, 1, 2, 3, 0, 0, 0, 0] },
    { ...stage, target: 16 },
    { ...stage, continued: "skip" },
    { ...stage, fixedTrack: "silent" },
    { ...stage, nextHint: -1 },
    null,
  ])
    assert(!validCue(JSON.parse(JSON.stringify({ ...cue, course: bad }))));
});
await test("デバッグの高確残G、進行、当落、次の色と曲指定は次のレバーでも維持し、途中変更は拒否", () => {
  let s = initial();
  assert(start(s, "boost"));
  assert(!applyPracticeDetails(s, "boost", { boost: 33 }));
  assert(applyPracticeDetails(s, "boost", { boost: 1 }));
  s = restore(s);
  finish(s);
  assert.equal(s.boost, 1);
  assert(start(s, "practice8"));
  assert(!applyPracticeDetails(s, "practice8", { game: 17 }));
  assert(
    applyPracticeDetails(s, "practice8", {
      game: 15,
      route: "retry",
      prize: "high",
      track: "guitar",
      marks: [0, 1, 1, 0, 3, 2],
      hint: 3,
    }),
  );
  s = restore(s);
  assert(stop(s, 1));
  assert(!applyPracticeDetails(s, "practice8", { prize: "" }));
  assert(stop(s, 2) && stop(s, 0));
  play(s, 1);
  assert.deepEqual(s.cue?.course?.marks, [0, 1, 1, 0, 3, 2, 3]);
  play(s, 1);
  assert.equal(s.lastClip, "guitar");
  play(s, 3);
  assert(s.high);
  assert(start(s, "fail8"));
  assert(applyPracticeDetails(s, "fail8", { songGame: 2, track: "drum" }));
  finish(s);
  assert.equal(s.lastClip, "");
  assert.equal(s.cue?.left, 2);
  play(s, 2);
  assert.equal(s.mode, "normal");
});

await test("8Gは練習のまま、赤マスで当選した課題曲を復元して次のレバーから3G演奏", () => {
  let s = initial();
  spin(s, "fail8");
  play(s, 6);
  spin(s, "strong", 0.1);
  const before = structuredClone(s.cue);
  assert(before?.course);
  assert.equal(before.prize, "cz");
  assert.equal(before.course.marks.length, 7);
  assert.equal(before.course.marks[6], 3);
  assert(maxBet(s));
  s = restore(s);
  assert.equal(practiceChange(s), null);
  assert.deepEqual(practiceDisplay(s), before);
  assert(start(s, "miss", () => 0.1));
  const song = structuredClone(s.spin?.cue);
  assert(song && !inPractice(song));
  assert.equal(song.prize, "cz");
  assert.equal(song.left, 3);
  assert.deepEqual(song.course?.marks, [...before.course.marks, 0]);
  assert.deepEqual(practiceDisplay(s), before);
  assert.deepEqual(s.cue, before);
  assert(stop(s, 1));
  s = restore(s);
  assert.equal(practiceChange(s), null);
  assert.deepEqual(practiceDisplay(s), before);
  assert(stop(s, 2));
  assert(stop(s, 0));
  assert.deepEqual(s.cue, song);
  assert.equal(practiceChange(s), null);
  play(s, 3);
  assert.equal(s.mode, "cz");
  assert.equal(s.games, 12);
});

await test("8G・16Gと楽曲の各Gで小役当選を反映し、白い枠と途中復元を維持", () => {
  for (const game of [8, 9, 10, 11, 16, 17, 18, 19]) {
    const secondHalf = game >= 16;
    let s = initial();
    spin(s, secondHalf ? "fail16" : "fail8");
    play(s, game - 1);
    assert.equal(s.cue?.prize, "");
    assert(start(s, "strong", () => 0.1));
    assert(stop(s, 1));
    s = restore(s);
    assert.equal(s.cue?.prize, "");
    const last = secondHalf ? 19 : 11;
    if (game === last) assert.equal(s.spin?.event, "cz");
    else assert.equal(s.spin?.cue?.prize, "cz");
    if (game === 8 || game === 16)
      assert.equal(s.spin?.cue?.course?.marks.at(-1), 0);
    assert(stop(s, 0) && stop(s, 2));
    play(s, last - game);
    assert.equal(s.mode, "cz");
  }
});

await test("8Gの通過では当選を後半に持ち越し、1曲目の失敗予定は当選で成功に変わる", () => {
  const pass = initial();
  spin(pass, "fail16");
  play(pass, 7);
  spin(pass, "strong", 0.1);
  assert.equal(pass.cue?.course?.continued, "skip");
  assert.equal(pass.cue?.course?.previous?.at(-1), 0);
  assert.equal(pass.cue?.prize, "cz");

  for (const prize of ["", "cz", "high"] as const) {
    const retry = initial();
    spin(retry, "retry16");
    assert(retry.cue);
    retry.cue.prize = prize;
    play(retry, 10);
    assert.equal(retry.cue?.course?.route, "retry");
    spin(retry, "strong", 0.1);
    assert.equal(retry.mode, "cz");
    assert.equal(retry.high, prize === "high");
  }
});

await test("押し順ベルは白のまま抽選せず、共通ベルだけを青で抽選する", () => {
  for (const route of ["fail8", "fail16", "retry16"] as const) {
    // The checkpoint and the first song draw without a colored lamp.
    for (const game of [1, 8, 9]) {
      for (const role of ["bell", "common"] as const) {
        const s = initial();
        spin(s, route);
        assert(s.cue);
        s.cue.prize = "";
        play(s, game - 1);
        // Below the blue win rate, and above the direct award rate.
        spin(s, role, 0.05);
        assert.equal(s.cue?.prize, role === "common" ? "cz" : "");
        if (game === 1)
          assert.deepEqual(s.cue?.course?.marks, [role === "common" ? 1 : 0]);
      }
    }
  }
  // A natural draw decides the common bell before the lamp.
  for (const [share, mark] of [
    [0.014, 1],
    [0.015, 0],
  ] as const) {
    const s = initial();
    spin(s, "fail8");
    // The role, the common bell, the direct award and then the lamp.
    const rolls = [0.2, share];
    assert(start(s, "", () => rolls.shift() ?? 0.99));
    assert.equal(s.spin?.role, "bell");
    assert.equal(!!s.spin?.common, mark === 1);
    finish(s);
    assert.deepEqual(s.cue?.course?.marks, [mark]);
  }
});

await test("同一設定の色別当選率は3経路と8G目の追加抽選で共通", () => {
  for (const setting of [1, 6] as const) {
    const rates =
      setting === 1
        ? ([
            ["common", 0.0669, 0.067],
            ["cherry", 0.1674, 0.1675],
            ["strong", 0.2847, 0.2848],
          ] as const)
        : ([
            ["common", 0.0975, 0.0976],
            ["cherry", 0.2427, 0.2428],
            ["strong", 0.4121, 0.4122],
          ] as const);
    for (const [role, win, miss] of rates) {
      for (const route of ["fail8", "fail16", "retry16"] as const) {
        for (const game of [1, 8]) {
          for (const rate of [win, miss]) {
            const s = initial();
            s.setting = setting;
            spin(s, route);
            assert(s.cue);
            s.cue.prize = "";
            play(s, game - 1);
            spin(s, role, rate);
            assert.equal(Boolean(s.cue?.prize), rate === win);
          }
        }
      }
    }
  }
});
await test("チャンスアップは楽器ごとの一言。赤だけ相方が驚き、内部キーは変わらない", () => {
  assert.deepEqual(hintColors, ["white", "blue", "green", "red"]);
  for (const [i, key] of (
    ["practiceBlue", "fullCombo", "excellent"] as const
  ).entries()) {
    const hint = ([1, 2, 3] as const)[i];
    const words = [cheers.drum[hint], cheers.guitar[hint]];
    assert(practiceFlags[key].endsWith(words.join("／")));
    for (const word of words)
      assert.equal(expressionFor(word), hint === 3 ? "surprise" : "joy");
    assert.equal(cheerSpeaker(false, hint), hint === 3 ? "ナギ" : "める");
    assert.equal(cheerSpeaker(true, hint), hint === 3 ? "める" : "ナギ");
  }
});
await test("改称前に保存した楽曲失敗の案内は、新しい言葉で復元する", () => {
  const s = initial();
  play(s, 3);
  for (const [old, now] of [
    ["チャレンジ失敗", "もう一歩…"],
    ["チャレンジ失敗　スタンプ開始！", "もう一歩…　スタンプ開始！"],
    ["まだまだ これから！", "まだまだ これから！"],
  ]) {
    const saved = { ...structuredClone(s), message: old };
    const { message, ...rest } = restoreGameState(saved);
    assert.equal(message, now);
    const { message: _, ...before } = s;
    assert.deepEqual(rest, before);
  }
});
