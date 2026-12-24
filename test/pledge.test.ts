import assert from "node:assert/strict";
import test from "node:test";
import { maxStageGames } from "../src/engine/boost.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { blueRate } from "../src/engine/judge-right.ts";
import { decideJudge, openJudge } from "../src/engine/live-judge.ts";
import { pledgeTurn, pledgeWaiting } from "../src/engine/pledge.ts";
import {
  period,
  showsMiddleCherry,
  stopCount,
  wrap,
} from "../src/engine/reels.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { playLine, rareNavigation } from "../src/play-lines.ts";
import { questionCut } from "../src/question-cut.ts";
import {
  beforeSettlement,
  displayedScene,
  holdScene,
} from "../src/scene-view.ts";
import { nextSceneCut, sceneStage } from "../src/scene-stage.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { fixTalkDraw, malformed, snapshot } from "./support.ts";

const reload = (s: GameState) => readTransfer(writeTransfer(snapshot(s))).s;
const said = (s: GameState) => {
  const { speaker, text, art } = playLine(displayedScene(s));
  return [speaker, text, art];
};

function lever(s: GameState, flag: Flag | "" = "miss", roll = 0.98) {
  assert(start(s, flag, () => roll));
  delete s.scene;
  delete s.reply;
}
// The cabinet keeps the outgoing screen at the third stop.
function press(s: GameState, reel: number, elapsed?: number) {
  const before = s.spin?.stopped.length === 2 ? beforeSettlement(s) : undefined;
  assert(stop(s, reel, elapsed));
  if (before) holdScene(s, before);
}
function game(s: GameState, flag: Flag | "" = "miss", roll = 0.98) {
  lever(s, flag, roll);
  for (const reel of s.spin!.nav ?? [0, 1, 2]) press(s, reel);
}

await test("中段チェリーの次のレバーから3ゲーム続き、最後に当選を渡す。どこで復元しても同じ", () => {
  for (const [roll, award, kind] of [
    [0.98, "judge", "judge"],
    [0.02, "legend", "legend"],
  ] as const) {
    let s = initial();
    lever(s, "middleCherry", roll);
    assert.equal(s.spin?.event, "");
    assert.equal(s.spin?.pledge, award);
    for (const reel of [0, 1, 2]) {
      // The cherry's own game never shows the frame.
      assert.equal(pledgeTurn(displayedScene(s)), 0);
      press(s, reel);
      s = reload(s);
    }
    assert(pledgeWaiting(s));
    assert.equal(pledgeTurn(displayedScene(s)), 0);
    assert.equal(s.at, 0);
    for (const turn of [1, 2, 3]) {
      lever(s);
      for (const reel of [2, 0, 1]) {
        assert.equal(pledgeTurn(s), turn);
        assert.equal(s.verdict, null);
        press(s, reel);
        s = reload(s);
      }
      assert.equal(pledgeTurn(displayedScene(s)), turn);
    }
    assert.equal(s.pledge, undefined);
    assert.equal(s.at, 1);
    assert.equal(s.verdict?.kind, kind);
    assert.deepEqual(questionCut(s.scene), {
      motif: "vow",
      line: "最高のライブ、見せてあげる！",
    });
  }
});

await test("セリフと絵はゲームごとに進む。最後の停止では絵だけを残す", () => {
  const s = initial();
  lever(s, "middleCherry");
  assert(rareNavigation(s));
  for (const line of [
    ["M", "ナギ、最高の予感がする！", undefined],
    ["N", "奇遇だね。私も。", undefined],
    ["M", "よし、ライブしよう！", undefined],
  ]) {
    press(s, s.spin!.stopped.length);
    assert.deepEqual(said(s), line);
  }
  for (const line of [
    ["M", "ドラムは、まかせて！", "vow-drum"],
    ["N", "ギターは、まかせて。", "vow-guitar"],
  ]) {
    lever(s);
    assert.deepEqual(said(s), line);
    for (const reel of [0, 1, 2]) {
      press(s, reel);
      assert.deepEqual(said(s), line);
    }
  }
  lever(s);
  assert.deepEqual(said(s), ["M", "二人そろえば？", "vow-duo"]);
  press(s, 0);
  assert.deepEqual(said(s), ["M", "二人そろえば？", "vow-duo"]);
  press(s, 1);
  assert.deepEqual(said(s), ["N", "負けなし。", "vow-duo"]);
  press(s, 2);
  assert.deepEqual(said(s), ["", "", "vow-duo"]);
});

await test("取りこぼしと逆押しでは、チェリーが見えるまで何も言わない。前兆は残る", () => {
  const missed = initial();
  lever(missed, "middleCherry");
  const quiet = said(missed);
  const from = wrap(17 + 5);
  const late = (wrap(missed.positions[0] - from) * period) / stopCount;
  press(missed, 0, late);
  assert(!showsMiddleCherry(missed));
  assert.deepEqual(said(missed), quiet);
  press(missed, 1);
  assert.deepEqual(said(missed), quiet);
  press(missed, 2);
  assert(!showsMiddleCherry(missed));
  assert.deepEqual(said(missed), ["M", "よし、ライブしよう！", undefined]);
  assert.equal(missed.pledge?.left, 3);

  const reversed = initial();
  lever(reversed, "middleCherry");
  press(reversed, 2);
  press(reversed, 1);
  assert.deepEqual(said(reversed), quiet);
  press(reversed, 0);
  assert(showsMiddleCherry(reversed));
  assert.deepEqual(said(reversed), ["M", "よし、ライブしよう！", undefined]);
});

await test("前兆中のレア役・天井・規定Gでは当選も会話も変わらない。設定0は前兆に入らない", () => {
  const s = initial();
  s.returning = true;
  game(s, "middleCherry");
  s.since = 249;
  s.ceiling = 250;
  for (const role of ["strong", "middleCherry", "cherry"] as const) {
    lever(s, role, 0.001);
    assert(rareNavigation(s));
    assert(!s.spin?.pledge && !s.spin?.cue && !s.spin?.park && !s.spin?.talk);
    for (const reel of [0, 1, 2]) press(s, reel);
    assert(!s.cue && !s.park && !s.boost);
    assert.equal(s.returning, !!s.pledge);
  }
  // Soon after an upper live, the next one is an upper live as well.
  assert.equal(s.verdict?.kind, "judge");
  assert.equal(s.judge?.floor, "double");
  assert(s.upper);
  assert.equal(s.at, 1);

  const closed = { ...initial(), setting: 0 as const };
  game(closed, "middleCherry", 0.02);
  assert.equal(closed.pledge, undefined);
  assert.equal(closed.mode, "normal");
});

await test("変則押しで止まる抽選は前兆の後まで先送りし、前兆の3ゲームでは増やさない", () => {
  const s = initial();
  lever(s, "middleCherry");
  for (const reel of [2, 1, 0]) press(s, reel);
  assert.equal(s.penalty, 1);
  while (s.pledge) {
    lever(s, "");
    assert.equal(s.spin?.idle, undefined);
    for (const reel of [2, 1, 0]) press(s, reel);
  }
  assert.equal(s.verdict?.kind, "judge");
  assert.equal(s.penalty, 1);
});

await test("どちらの当選先もLIVE JUDGEを通る。7は通常の抽選で決まり、払い出しの後に50GのライブRUSHへ進む", () => {
  const blue = blueRate(1, false);
  for (const [roll, kind, medals] of [
    [blue - 0.001, "blue", 0],
    [blue + 0.001, "double", 200],
    [0.99, "bonus", 100],
  ] as const) {
    let s = initial();
    game(s, "middleCherry");
    while (s.pledge) game(s);
    assert.equal(s.verdict?.kind, "judge");
    assert.deepEqual(s.judge, { floor: "bonus", step: "win", setting: 1 });
    game(s);
    assert.equal(s.bonusNotice?.kind, "judge");
    assert(openJudge(s));
    s = reload(s);
    assert.equal(s.judge?.step, "ready");
    assert(decideJudge(s, () => roll));
    assert.equal(s.bonusType, kind);
    assert.equal(s.left, medals);
    assert.equal(s.at, 1);
    assert.equal(s.chain, 1);
    s = reload(s);
    while (s.mode === "bonus") game(s, "bell");
    assert.deepEqual([s.mode, s.phase, s.left], ["rush", "main", 50]);
    assert(!s.upper);
  }

  const drive = initial();
  game(drive, "middleCherry", 0.02);
  while (drive.pledge) game(drive);
  assert.equal(drive.judge?.drive, true);
  game(drive);
  assert(openJudge(drive));
  assert.equal(drive.judge?.step, "ready");
  assert(decideJudge(drive, () => assert.fail("DUAL DRIVE rerolled")));
  assert.equal(drive.mode, "legend");
});

await test("担当パートは中段チェリーの当選で選び、ライブ中のボーナスでは変えない", () => {
  for (const [roll, track] of [
    [0.4, "drum"],
    [0.6, "guitar"],
  ] as const) {
    const s = initial();
    game(s, "middleCherry");
    while (s.pledge) game(s, "miss", roll);
    assert.equal(s.track, track);
    game(s);
    assert(openJudge(s));
    decideJudge(s, () => 0.99);
    while (s.mode === "bonus") game(s, "bell");
    s.track = "guitar";
    lever(s, "judge", 0.4);
    assert.equal(s.spin?.track, "guitar");
  }
});

await test("当選先は7かDUAL DRIVEを告げるレバーまで、告知の絵と履歴から分からない", (t) => {
  t.after(fixTalkDraw(0).restore);
  const seen = [0.98, 0.02].map((roll) => {
    const s = initial();
    game(s, "middleCherry", roll);
    while (s.pledge) game(s);
    assert(s.scene?.pledge);
    assert(start(s, "miss", () => 0.98));
    assert.equal(s.premiere, undefined);
    return s.history.slice(1).map(({ label }) => label);
  });
  assert.deepEqual(seen[0], seen[1]);
});

await test("プロローグBONUSを予定していた古い保存は、LIVE JUDGEへ進む", () => {
  const s = initial();
  lever(s, "middleCherry");
  const drawn = structuredClone(s);
  Object.assign(drawn.spin!, { pledge: "at" });
  assert.equal(reload(drawn).spin?.pledge, "judge");
  for (const reel of [0, 1, 2]) press(s, reel);
  const old = (state: GameState) => {
    const copy = structuredClone(state);
    Object.assign(copy.pledge!, { award: "at" });
    if (copy.spin?.event) Object.assign(copy.spin, { event: "at" });
    return copy;
  };
  while (s.pledge) {
    assert.deepEqual(reload(old(s)).pledge, s.pledge);
    lever(s);
    assert.deepEqual(reload(old(s)).spin?.event, s.spin?.event);
    for (const reel of [0, 1, 2]) press(s, reel);
  }
  assert.equal(s.verdict?.kind, "judge");
});

await test("公園・練習・特訓場からは、次のレバーで場面をつないで抜ける", () => {
  const park = { ...initial(), liveEnded: true as const };
  game(park);
  const practice = initial();
  game(practice, "practice8");
  const room = {
    ...initial(),
    boost: maxStageGames,
    boostView: "stage" as const,
  };
  for (const s of [initial(), park, practice, room]) {
    game(s, "middleCherry");
    assert(!s.park && !s.cue && !s.boost);
    const held = reload(s);
    assert(held.scene?.readout);
    const old = sceneStage(displayedScene(held));
    lever(held);
    assert.equal(nextSceneCut(held, old, true, false), "return");
    assert.equal(held.boostView, "");
  }
});

await test("デバッグで別の結果を指定したら前兆を終える。不正な保存値は拒否する", () => {
  const s = initial();
  game(s, "middleCherry");
  const other = reload(s);
  game(other, "cz");
  assert.equal(other.pledge, undefined);
  assert.equal(other.mode, "cz");
  for (const patch of [
    { pledge: { left: 4, award: "judge" } },
    { pledge: { left: 2, award: "opening" } },
    { pledge: { left: 2, award: "judge", omen: "phone" } },
    { mode: "rush" },
    { cue: { track: "duo", left: 3, prize: "" } },
  ])
    assert.throws(() => readTransfer(malformed({ s: { ...s, ...patch } })));
  lever(s);
  assert.throws(() =>
    readTransfer(malformed({ s: { ...s, spin: { ...s.spin, event: "at" } } })),
  );
});
