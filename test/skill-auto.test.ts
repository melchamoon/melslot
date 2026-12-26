import assert from "node:assert/strict";
import test from "node:test";
import { initial, start, stop } from "../src/engine/game.ts";
import { normalCeiling } from "../src/engine/ceiling.ts";
import { decideJudge, openJudge } from "../src/engine/live-judge.ts";
import { pledgeGames } from "../src/engine/pledge.ts";
import { autoInterval } from "../src/auto-pace.ts";
import { checkedAward } from "../src/engine/verdict.ts";
import { premiereIds } from "../src/premiere.ts";
import { restoreGameState } from "../src/save-state.ts";
import {
  pauseOnJudge,
  pauseOnLever,
  type AutoStop,
} from "../src/skills/auto-stops.ts";
import { progress, useFlag } from "../src/skills/progress.ts";
import { setSkills } from "../src/debug/skills.ts";

await test("取得済みのオートは旧セーブでも残し、速打ちLv.5を補う", () => {
  for (const waitCut of [undefined, 1, 4, 5]) {
    const s = setup("bonus");
    progress(s).levels = { autoPlay: 2, waitCut };
    const p = restoreGameState(structuredClone(s)).skills!;
    assert.deepEqual(p.levels, { autoPlay: 2, waitCut: 5 });
    assert.equal(p.autoSkipEffects, undefined);
    assert.deepEqual(p.autoStops, ["bonus"]);
  }
});
await test("演出オフは等速でウェイトを守り、倍速以上は操作時間だけを使う", () => {
  for (const wait of [4100, 3500, 3000, 2500, 2000, 0]) {
    assert.equal(autoInterval(wait, 1), wait || 860);
    for (const rate of [2, 4, 8, 16, 32])
      assert.equal(autoInterval(wait, rate), 860 / rate);
  }
});

function setup(...choices: AutoStop[]) {
  const s = initial();
  progress(s).levels = { autoPlay: 2, waitCut: 5 };
  progress(s).autoStops = choices;
  return s;
}
await test("RUSH突入は各直撃スキルによる初当たりの告知で停止する", () => {
  for (const id of ["flagRed7", "flagBlue7", "flagDual"] as const) {
    const s = initial();
    setSkills(s, true);
    progress(s).autoStops = ["rush"];
    assert(useFlag(s, id));
    assert(start(s, "", () => 0.98));
    assert(!pauseOnLever(s));
    for (const reel of [0, 1, 2]) assert(stop(s, reel));
    assert.equal(s.at, 1);
    assert(!pauseOnLever(s));
    const saved = restoreGameState(structuredClone(s));
    assert(start(saved, "", () => 0.98));
    assert(pauseOnLever(saved));
  }
});

await test("RUSH突入は中段チェリーの初当たりで停止し、同じライブの追加当選では止まらない", () => {
  const s = setup("rush");
  const highRoll = () => 0.99;
  function finish() {
    for (const reel of s.spin!.nav ?? [0, 1, 2]) assert(stop(s, reel));
  }
  assert(start(s, "middleCherry", highRoll));
  assert(!pauseOnLever(s));
  finish();
  while (s.pledge) {
    assert(start(s, "miss", highRoll));
    assert(!pauseOnLever(s));
    finish();
  }
  assert(start(s, "miss", highRoll));
  assert(pauseOnLever(s));
  finish();
  assert(openJudge(s) && decideJudge(s, highRoll));
  while (s.mode === "bonus") {
    assert(start(s, "bell", highRoll));
    finish();
  }
  assert.equal(s.mode, "rush");
  assert(start(s, "judge", highRoll));
  finish();
  assert.equal(s.hits, 2);
  assert.equal(s.at, 1);
  assert(start(s, "", highRoll));
  assert.equal(s.spin?.verdict?.kind, "judge");
  assert(!pauseOnLever(s));
});
await test("設定0の天井では前兆と最終停止を通過し、初当たりの告知でRUSH突入として止まる", () => {
  const s = setup("rush");
  s.setting = 0;
  s.since = s.games = normalCeiling - pledgeGames - 1;
  while (s.games < normalCeiling) {
    assert(start(s, "", () => 0.99));
    assert(!pauseOnLever(s));
    for (const reel of [0, 1, 2]) assert(stop(s, reel));
  }
  assert.equal(s.verdict?.kind, "legend");
  assert(!pauseOnLever(s));
  assert(start(s, "", () => 0.99));
  assert(pauseOnLever(s));
});

await test("告知前の内部当選では止めず、選択した告知のレバーで停止する", () => {
  for (const [kind, clip, option] of [
    ["cz", "session", "session"],
    ["high", "session", "session"],
    ["extra", "session", "session"],
    ["judge", "bonus", "bonus"],
    ["opening", "live", "rush"],
    ["upper", "live", "rush"],
  ] as const) {
    const s = setup(option);
    s.verdict = checkedAward(kind, clip);
    assert(s.verdict);
    assert(!pauseOnLever(s));
    assert(start(s, "", () => 0.98));
    assert(pauseOnLever(s), kind);
    progress(s).autoStops = [];
    assert(!pauseOnLever(s));
  }
});
await test("プレミア告知は絵の種類にかかわらずボーナス当選の指定でのみ停止する", () => {
  const s = setup("premium", "drive");
  s.verdict = checkedAward("judge", "bonus");
  assert(start(s, "", () => 0.98));
  delete s.premiere;
  assert(!pauseOnLever(s));
  for (const id of premiereIds) {
    s.premiere = id;
    progress(s).autoStops = ["premium", "drive"];
    assert(!pauseOnLever(s));
    progress(s).autoStops = ["bonus"];
    assert(pauseOnLever(s));
  }
});
await test("プレミア演出はパロディ開始時に、上乗せステージ突入はDUAL DRIVE確定時に停止する", () => {
  const s = setup("premium", "drive");
  s.parody = { route: "normal", id: "notebook", turn: 1 };
  assert(pauseOnLever(s));
  s.parody.turn++;
  assert(!pauseOnLever(s));
  delete s.parody;
  s.mode = "legend";
  assert(pauseOnJudge(s));
  progress(s).autoStops = ["premium"];
  assert(!pauseOnJudge(s));
});
await test("上乗せステージ突入は通常・上位の青7で止まり、赤7とダブルでは止まらない", () => {
  for (const upper of [false, true]) {
    const s = setup("drive");
    s.upper = upper;
    s.mode = "bonus";
    s.judge = { step: "seven", kind: "blue", floor: "double", setting: 6 };
    assert(pauseOnJudge(s));
    s.judge.kind = "double";
    assert(!pauseOnJudge(s));
    if (!upper) {
      s.judge = { step: "seven", kind: "bonus", floor: "bonus", setting: 6 };
      assert(!pauseOnJudge(s));
    }
  }
});
await test("通常・上位で青7を引いてもプレミア演出の指定では止まらない", () => {
  for (const upper of [false, true]) {
    const s = setup("premium");
    s.upper = upper;
    s.mode = "bonus";
    s.judge = { step: "seven", kind: "blue", floor: "double", setting: 6 };
    assert(!pauseOnJudge(s));
  }
  const s = setup("premium");
  s.verdict = checkedAward("blue", "premium");
  assert(start(s, "", () => 0.98));
  assert(!pauseOnLever(s));
});
await test("以前のセーブからフィナーレの停止条件だけを除外する", () => {
  const s = setup("premium");
  Reflect.set(progress(s), "autoStops", ["premium", "finale", "drive"]);
  assert.deepEqual(restoreGameState(structuredClone(s)).skills?.autoStops, [
    "premium",
    "drive",
  ]);
  Reflect.set(progress(s), "autoStops", ["finale"]);
  assert.equal(
    restoreGameState(structuredClone(s)).skills?.autoStops,
    undefined,
  );
});
await test("最小化と停止条件をセーブで保持し、未知の条件は受け入れない", () => {
  const s = setup("session", "bonus");
  progress(s).autoSkipEffects = true;
  progress(s).autoCompact = true;
  assert.deepEqual(restoreGameState(structuredClone(s)).skills, s.skills);
  Reflect.set(progress(s), "autoStops", ["invalid"]);
  assert.throws(() => restoreGameState(structuredClone(s)));
});
