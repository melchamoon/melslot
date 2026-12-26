import library from "../src/parody/library.json" with { type: "json" };
import { enterDaily } from "../src/daily-stage.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { maxStageGames } from "../src/engine/boost.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { blueRate } from "../src/engine/judge-right.ts";
import { decideJudge, openJudge } from "../src/engine/live-judge.ts";
import { choices, prepareParody } from "../src/debug/parody.ts";
import {
  period,
  showsMiddleCherry,
  stopCount,
  wrap,
} from "../src/engine/reels.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { playLine, rareNavigation } from "../src/play-lines.ts";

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

await test("全パロディで演出中のレア小役と再度の中段チェリーにびっくりナビを出さない", () => {
  for (const key of Object.keys(choices)) {
    const { state } = prepareParody(initial(), key)!;
    game(state, "middleCherry");
    for (const role of [
      "cherry",
      "melon",
      "chance",
      "strong",
      "middleCherry",
    ] as const) {
      const s = structuredClone(state);
      lever(s, role);
      for (const reel of [2, 0, 1]) {
        assert(!rareNavigation(s), key + " " + role);
        press(s, reel);
      }
      assert(!rareNavigation(s));
    }
  }
});

for (const key of Object.keys(choices))
  await test("レバーごとに1G進み、各停止で復元できる " + key, () => {
    const preview = prepareParody(initial(), key)!;
    let s = preview.state;
    const id = key === "mai" ? "shop" : key;
    for (let turn = 1; turn <= preview.games; turn++) {
      lever(s, turn === 1 ? "middleCherry" : "miss");
      assert(s.parody);
      assert.equal(s.parody.id, id);
      if (turn === 1) {
        const { games } = library[s.parody.id];
        assert.equal(games[0].length, 1);
        assert.equal(preview.games, games.length);
      }
      assert.equal(s.parody.turn, turn);
      assert(!rareNavigation(s));
      if (id !== "shop") assert(!s.spin?.verdict?.won);
      else if (turn === 1)
        assert.equal(s.parody?.route, key === "mai" ? "mai" : "pt");
      for (const reel of [0, 1, 2]) {
        s = reload(s);
        assert(!rareNavigation(s));
        press(s, reel);
        assert.equal(s.parody?.turn, turn);
      }
      s = reload(s);
    }
    if (id !== "shop") {
      lever(s);
      assert(!s.parody);
      assert(s.spin?.verdict?.won);
      for (const r of [0, 1, 2]) press(s, r);
      assert(openJudge(s));
    } else if (key === "mai") assert(s.legend!.total >= 500);
    else assert.equal(s.points, 1000);
  });
await test("狂戦士の決済は1G目の第3停止でめるからナギに交代する", () => {
  const normal = initial(enterDaily("records"));
  for (const s of [normal, prepareParody(initial(), "cardduel")!.state]) {
    lever(s, "middleCherry");
    const mel = ["M", "この子、欲しい〜！", undefined];
    const nagi = ["N", "もう財布からっぽじゃない", undefined];
    for (const reel of [2, 1, 0]) {
      assert(!rareNavigation(s));
      assert(!rareNavigation(reload(s)));
      assert.deepEqual(said(s), mel);
      assert.deepEqual(said(reload(s)), mel);
      press(s, reel);
    }
    assert.deepEqual(said(s), nagi);
    assert.deepEqual(said(reload(s)), nagi);
    lever(s);
    assert.deepEqual(said(s), ["", "", undefined]);
  }
});

await test("取りこぼしと逆押しでも当選レバーからパロディを表示する", () => {
  const missed = initial(enterDaily("night"));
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
  assert.deepEqual(said(missed), quiet);
  assert.equal(missed.parody?.turn, 1);

  const reversed = initial(enterDaily("night"));
  lever(reversed, "middleCherry");
  press(reversed, 2);
  press(reversed, 1);
  assert.deepEqual(said(reversed), quiet);
  press(reversed, 0);
  assert(showsMiddleCherry(reversed));
  assert.deepEqual(said(reversed), quiet);
});

await test("前兆中のレア役・天井・規定Gでは当選も会話も変わらない。設定0は前兆に入らない", () => {
  const s = initial();
  s.daily = enterDaily("night");
  s.returning = true;
  game(s, "middleCherry");
  s.since = 249;
  s.ceiling = 250;
  for (const role of [
    "strong",
    "middleCherry",
    "cherry",
    "melon",
    "chance",
  ] as const) {
    lever(s, role, 0.001);
    assert(!rareNavigation(s));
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

await test("最終Gに逆回転していた保存は表示中のゲームを維持し、残りを1G増やす", () => {
  const s = initial();
  game(s, "middleCherry");
  const old = structuredClone(s);
  old.pledge!.left--;
  assert.deepEqual(reload(old).pledge, s.pledge);
  while (s.pledge!.left > 1) game(s);
  lever(s);
  const pending = structuredClone(s);
  pending.parody!.turn--;
  assert.deepEqual(reload(pending).parody, s.parody);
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

await test("公園・練習・特訓場を抜けてもパロディの途中で別の場面転換を挟まない", () => {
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
    assert.equal(held.parody?.turn, 2);
    assert.equal(nextSceneCut(held, old, true, false), undefined);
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
    { pledge: { left: 10, award: "judge" } },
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

await test("通常・超セッションで自然当選したソードマスターの最終Gは各停止から復元できる", () => {
  for (const high of [false, true]) {
    let s: GameState = { ...initial(), mode: "cz", left: 2, high };
    const rolls = [0.00001, 0.98];
    for (let turn = 1; turn <= 5; turn++) {
      assert(start(s, "", () => rolls.shift() ?? 0.98));
      assert.equal(s.spin?.forced, false);
      assert.equal(s.parody?.turn, turn);
      if (turn === 5) {
        assert.equal(s.spin?.event, "judge");
        const invalid = structuredClone(s);
        invalid.parody!.turn--;
        assert.throws(() => reload(invalid), /invalid live judge/);
      }
      for (const reel of [0, 1, 2]) {
        s = reload(s);
        press(s, reel);
      }
    }
    assert.equal(s.verdict?.kind, "judge");
    game(s, "");
    assert(openJudge(s));
  }
});
await test("セッション突入告知で保留して復元し、次のベルの出目を保って放出する", () => {
  let s = initial();
  game(s, "cz");
  game(s, "middleCherry");
  assert.equal(s.cherryStock, 1);
  assert.equal(s.parody, undefined);
  s = reload(s);
  lever(s, "bell");
  assert.equal(s.spin?.role, "bell");
  assert.equal(s.cherryStock, undefined);
  assert.deepEqual(s.parody, { id: "finale", route: "session", turn: 1 });
  for (const i of [0, 1, 2]) press(s, i);
  for (let i = 0; i < 4; i++) game(s);
  game(s);
  assert(openJudge(s));
});
await test("当選前兆中の再当選は確定画面を通り越して払い出し中に1個ずつ使う", () => {
  let s = prepareParody(initial(), "notebook")!.state;
  game(s, "middleCherry");
  game(s, "middleCherry");
  game(s, "middleCherry");
  s = reload(s);
  assert.equal(s.cherryStock, 2);
  while (s.pledge) game(s);
  game(s);
  assert.equal(s.cherryStock, 2);
  assert(openJudge(s));
  assert(decideJudge(s, () => 0.98));
  game(s);
  assert.equal(s.parody?.route, "pt");
  assert.equal(s.cherryStock, 1);
  assert.equal(s.points, 1000);
  for (let i = 0; i < 5; i++) game(s);
  assert.equal(s.cherryStock, 1);
});
await test("払い出しは5Gを確保できる境界を判定し、MAXでも保留する", () => {
  for (const [left, points, stock] of [
    [45, 0, true],
    [46, 0, false],
    [100, 1000, true],
  ] as const) {
    const s = prepareParody(initial(), "shop")!.state;
    s.left = left;
    s.points = points;
    game(s, "middleCherry");
    assert.equal(!!s.cherryStock, stock);
    assert.equal(s.points, stock ? points : 1000);
    assert.equal(s.parody?.id, stock ? undefined : "shop");
    if (left === 45) {
      for (let i = 0; i < 3; i++) game(s, "bell");
      game(s);
      assert.equal(s.parody?.id, "shinken");
      assert.equal(s.cherryStock, undefined);
    }
  }
});
await test("設定0の通常・超セッションではストックも放出もしない", () => {
  for (const high of [true, false]) {
    const s: GameState = {
      ...initial(),
      setting: 0,
      mode: "cz",
      left: 8,
      high,
    };
    game(s, "middleCherry");
    assert.equal(s.parody, undefined);
    assert.equal(s.cherryStock, undefined);
  }
});
await test("直撃前兆で保留し、告知ゲームを経てプロローグで放出する", () => {
  let s = initial();
  game(s, "omen");
  game(s, "middleCherry");
  assert.equal(s.cherryStock, 1);
  while (s.pledge) game(s);
  game(s);
  assert.equal(s.cherryStock, 1);
  s = reload(s);
  game(s);
  assert.equal(s.parody?.route, "pt");
  assert.equal(s.cherryStock, undefined);
  assert.equal(s.points, 1000);
});
await test("DUAL BONUSの放出レバーで成立した強セッション目の枚数を失わない", () => {
  let s = prepareParody(initial(), "mai")!.state;
  s.cherryStock = 1;
  lever(s, "strong", 0.1);
  assert.equal(s.spin?.role, "strong");
  assert.equal(s.spin?.value, 600);
  s = reload(s);
  for (const r of [0, 1, 2]) press(s, r);
  assert.equal(s.legend?.value, 600);
  assert.equal(s.cherryStock, undefined);
});
