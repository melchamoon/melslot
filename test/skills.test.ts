import assert from "node:assert/strict";
import test from "node:test";
import { setSkills } from "../src/debug/skills.ts";
import { emptyMeter } from "../src/engine/counters.ts";
import { drawClimb, flyOn } from "../src/engine/climb.ts";
import { initial, borrow, start, stop } from "../src/engine/game.ts";
import { decideJudge, openJudge } from "../src/engine/live-judge.ts";
import { medalDifference } from "../src/engine/medals.ts";
import { changeSeat, resetSeat } from "../src/engine/seat.ts";
import { drawSection } from "../src/engine/session-run.ts";
import { drawTurn, openSky, stopTurn } from "../src/engine/sky.ts";
import { beforeSettlement, holdScene } from "../src/scene-view.ts";
import type { GameState } from "../src/engine/types.ts";
import { restoreGameState } from "../src/save-state.ts";
import { byId, skills } from "../src/skills/catalog.ts";
import {
  buy,
  count,
  hasNewSkills,
  markSkillsSeen,
  progress,
  skillWait,
  status,
  toggle,
  unlocked,
  usable,
  useFlag,
  waitLeft,
} from "../src/skills/progress.ts";

const highRoll = () => 0.99;
const restore = (s: GameState) => restoreGameState(structuredClone(s));
function spinOnce(s: GameState) {
  assert(start(s, "", highRoll));
  for (const i of s.spin!.nav ?? [0, 1, 2]) assert(stop(s, i));
}

await test("累計200Gから、前提・レベル・ゲーム数を満たしたスキルだけ買える", () => {
  const s = initial();
  s.games = 199;
  assert(!buy(s, "waitCut"));
  assert(!buy(s, "autoAim"));
  spinOnce(s);
  assert(unlocked(s));
  assert(!buy(s, "autoAim"));
  assert(buy(s, "waitCut"));
  assert.equal(skillWait(s), 3500);
  assert(!buy(s, "waitCut"));
  s.games = 249;
  assert(!buy(s, "autoAim"));
  spinOnce(s);
  assert(buy(s, "autoAim"));
  assert(!buy(s, "autoAim"));
  assert.equal(s.skills?.spent, 0);
  s.games = 600;
  toggle(s, "waitCut");
  assert.equal(skillWait(restore(s)), 4100);
  for (let lv = 1; lv < 5; lv++) {
    assert(!buy(s, "autoPlay"));
    assert(buy(s, "waitCut"));
  }
  assert(buy(s, "autoPlay"));
  assert(!buy(s, "autoPlay"));
  assert(!buy(s, "trainingInvite"));
  assert(!buy(s, "parkPromise"));
});

await test("既読の取得候補はメダルが増減しても再通知せず、新しい候補だけを知らせる", () => {
  const s = initial();
  s.games = 199;
  assert(!hasNewSkills(s));
  s.games++;
  assert(hasNewSkills(s));
  assert(markSkillsSeen(s));
  assert(!markSkillsSeen(s));
  assert(!hasNewSkills(restore(s)));
  s.coins = 800;
  assert(hasNewSkills(s));
  assert(markSkillsSeen(s));
  s.coins--;
  assert(!hasNewSkills(s));
  s.coins++;
  assert(!hasNewSkills(restore(s)));
  setSkills(s, false);
  assert(hasNewSkills(s));
});

await test("購入後に同じ数の候補が残っても、新しい前提解放や次のレベルは通知する", () => {
  const s = initial();
  s.games = 250;
  assert(markSkillsSeen(s));
  assert(buy(s, "waitCut"));
  assert(hasNewSkills(s));
  assert(markSkillsSeen(s));
  assert.deepEqual(s.skills?.seen, { waitCut: 1, autoAim: 1 });
  assert(!hasNewSkills(restore(s)));
  s.games = 300;
  assert(hasNewSkills(s));
  assert(markSkillsSeen(s));
  assert.equal(s.skills?.seen?.waitCut, 2);
  assert(!hasNewSkills(restore(s)));
  assert.throws(() =>
    restore({ ...s, skills: { ...progress(s), seen: { waitCut: 99 } } }),
  );
});

await test("先に目押しを取った旧セーブでは無料の速打ちLv.1を補う", () => {
  const s = initial();
  s.games = 250;
  assert(!buy(s, "autoAim"));
  progress(s).levels.autoAim = 1;
  const migrated = restore(s);
  assert.equal(skillWait(migrated), 3500);
  assert.equal(migrated.skills?.levels.autoAim, 1);
  assert.equal(migrated.coins, s.coins);
});

await test("告知待ちの当選では取得条件・新着・未体験の表示を先に変えない", () => {
  const s = initial();
  s.games = 30000;
  s.coins = 100000;
  s.totalOut = 99500;
  s.hits = 199;
  for (const skill of [
    "parkPromise",
    "trainingInvite",
    "extraPractice",
    "superSession",
    "giftBox",
    "red7Double",
    "blue7Up",
  ] as const)
    assert(buy(s, skill));
  markSkillsSeen(s);
  assert(!hasNewSkills(s));
  assert(start(s, "legend", highRoll));
  const before = beforeSettlement(s);
  for (const reel of [0, 1, 2]) assert(stop(s, reel));
  holdScene(s, before);
  assert.equal(s.hits, 200);
  assert.equal(count(s, "games"), 30001);
  assert.equal(count(s, "hits"), 199);
  assert.equal(count(s, "top"), 0);
  assert.equal(count(s, "dual"), 0);
  assert(!hasNewSkills(s));
  assert(!buy(s, "dualDriveUp"));
  const saved = restore(s);
  assert.equal(status(saved, byId.dualDriveUp), "cond");
  assert(start(saved, "", highRoll));
  delete saved.scene;
  assert.equal(count(saved, "hits"), 200);
  assert.equal(count(saved, "top"), 1);
  assert.equal(count(saved, "dual"), 0);
  assert(hasNewSkills(saved));
  assert(buy(saved, "dualDriveUp"));
});

await test("旧セーブの累計借入を未消費扱いせず、復元直後のBETから残額を減らす", () => {
  const s = initial();
  s.games = 3487;
  s.coins = 1308;
  s.loan = 3500;
  s.totalIn = 9003;
  s.totalOut = 6311;
  const saved = restore(s);
  assert.equal(saved.skills?.borrowed, 502);
  assert.equal(usable(saved), 806);
  spinOnce(saved);
  assert.equal(saved.skills?.borrowed, 499);
  assert(buy(saved, "parkPromise"));
  assert.equal(usable(restore(saved)), 6);
});

await test("通常時0Gへのリセットは予約だけを解除し、取得やチャージを維持する", () => {
  const s = initial();
  setSkills(s, true);
  delete progress(s).levels.chargeCut;
  assert(useFlag(s, "flagBell"));
  spinOnce(s);
  assert(useFlag(s, "flagBlue7"));
  const next = restore(resetSeat(s));
  assert.equal(s.skills?.flag, "flagBlue7");
  assert.equal(next.skills?.flag, undefined);
  assert.deepEqual(next.skills?.levels, s.skills?.levels);
  assert.equal(next.skills?.charging.flagBell, byId.flagBell.charge);
  assert(start(next, "", highRoll));
  assert.equal(next.spin?.skillFlag, undefined);
  assert.equal(next.spin?.event, "");
});

await test("貸出分を購入には使えず、消費しても出玉の差枚と入出枚数が変わらない", () => {
  const s = initial();
  s.games = 200;
  s.coins = 0;
  s.totalIn = 500;
  borrow(s);
  s.coins += 799;
  s.totalOut = 799;
  assert.equal(usable(s), 799);
  assert(!buy(s, "parkPromise"));
  spinOnce(s);
  assert.equal(usable(s), 799);
  s.coins++;
  s.totalOut++;
  const difference = medalDifference(s);
  assert(buy(s, "parkPromise"));
  assert.equal(usable(s), 0);
  assert.equal(medalDifference(restore(s)), difference);
  assert.equal(s.totalOut, 800);
  assert.equal(s.skills?.spent, 800);
});

await test("取得条件を満たす順に全スキルを買える。短縮中のチャージも復元可能", () => {
  const s = initial();
  s.games = 200000;
  s.hits = 1000;
  s.meters[1] = {
    ...emptyMeter(),
    games: s.games,
    hits: s.hits,
    blue: 20,
    red: 980,
  };
  s.coins = 2_000_000;
  s.totalOut = s.coins - 500;
  assert(buy(s, "flagBell"));
  assert(useFlag(s, "flagBell"));
  spinOnce(s);
  assert.equal(waitLeft(s, byId.flagBell), 300);
  for (const { cut } of byId.chargeCut.levels) {
    assert(buy(s, "chargeCut"));
    assert.equal(waitLeft(restore(s), byId.flagBell), 3 * (100 - cut!));
  }
  assert(!useFlag(s, "flagBlue7"));
  for (let pass = 0; pass < skills.length; pass++) {
    let changed = false;
    for (const skill of skills) {
      while (buy(s, skill.id)) changed = true;
    }
    if (!changed) break;
  }
  assert.equal(new Set(skills.map((skill) => skill.id)).size, 44);
  const saved = restore(s);
  for (const skill of skills)
    assert.equal(
      saved.skills?.levels[skill.id],
      skill.levels.length,
      skill.name,
    );
  assert.equal(s.skills?.levels.autoPlay, 6);
  assert.throws(() =>
    restore({ ...s, skills: { ...progress(s), levels: { flagMiddle: 1 } } }),
  );
});

await test("中段チェリーブーストは10Gで終了、途中で当選したらそのゲームで終了", () => {
  const s = initial();
  setSkills(s, true);
  assert(useFlag(s, "middleChance"));
  for (let i = 0; i < 9; i++) spinOnce(s);
  assert.equal(restore(s).skills?.high, 1);
  spinOnce(s);
  assert.equal(s.skills?.high, undefined);
  assert(useFlag(s, "middleChance"));
  assert(start(s, "", () => 0.02));
  assert.equal(s.spin?.role, "middleCherry");
  for (const i of [0, 1, 2]) assert(stop(s, i));
  assert.equal(s.skills?.high, undefined);
  assert.equal(restore(s).skills?.lastHigh, 1);
});

for (const id of ["flagRed7", "flagBlue7", "flagDual"] as const) {
  await test(
    id + "の予約を回転中・確定後に復元し、JUDGEではゲーム数を進めない",
    () => {
      let s = initial();
      setSkills(s, true);
      delete progress(s).levels.chargeCut;
      assert(useFlag(s, id));
      assert(!useFlag(s, "flagBell"));
      assert(start(s, "", highRoll));
      s = restore(s);
      assert.equal(s.spin?.skillFlag, id);
      for (const i of [0, 1, 2]) assert(stop(s, i));
      assert.equal(s.forced, 0);
      assert.equal(s.skills?.flag, undefined);
      assert.equal(s.skills?.charging[id], byId[id].charge);
      s = restore(s);
      spinOnce(s);
      s = restore(s);
      assert(openJudge(s));
      s = restore(s);
      assert(decideJudge(s, highRoll));
      assert.equal(s.games, 2);
      assert.equal(s.skills?.charging[id], byId[id].charge! - 1);
      assert.equal(
        restore(s).bonusType,
        id === "flagDual" ? "legend" : id === "flagRed7" ? "bonus" : "blue",
      );
    },
  );
}

await test("開幕突破は3種類のセッションで演奏1G目だけに適用する", () => {
  for (const kind of ["cz", "high", "extra"] as const) {
    for (const [index, rate] of [0.6, 0.8, 1].entries()) {
      const s = initial();
      s.mode = kind === "extra" ? "extra" : "cz";
      s.high = kind === "high";
      s.left = 8;
      progress(s).levels.openingBreak = index + 1;
      drawSection(s, "miss", () => rate - 0.00001);
      assert(s.run?.clear);
      drawSection(s, "miss", () => rate - 0.00001);
      assert.equal(s.run?.part, 1);
      assert(!s.run?.clear);
      if (rate < 1) {
        const fresh: GameState = { ...s, run: undefined };
        drawSection(fresh, "miss", () => rate);
        assert(!fresh.run?.clear);
      }
    }
  }
});

await test("STAR MINEは最初の9個に必要な虹玉を補い、再点火でも復活は1回まで", () => {
  for (const target of [1, 2]) {
    const levels = {
      rainbowShell: 1,
      doubleRainbow: target - 1,
      mineRevival: 3,
    };
    const a = openSky();
    function playTurn(r: number) {
      drawTurn(a, "miss", () => r, levels);
      for (const [i, reel] of [2, 0, 1].entries()) stopTurn(a, reel, i + 1);
    }
    for (let i = 0; i < 3; i++) playTurn(0);
    assert.equal(a.stock.flat().length, 9);
    assert.equal(a.stock.flat().filter((n) => n === 200).length, target);
    const boundary = structuredClone(a);
    drawTurn(boundary, "miss", () => 0.5, levels);
    assert.equal(boundary.turn?.returns, false);
    playTurn(0.49999);
    assert.equal(a.left, 2);
    playTurn(0);
    assert.equal(a.stock.flat().filter((n) => n === 200).length, 0);
    playTurn(0);
    assert.equal(a.turn?.returns, false);
    assert.equal(a.left, 0);
  }
});

await test("皆勤賞はカードなしでの連続失敗をレベル順に5、4、3回数える", () => {
  for (const [i, n] of [5, 4, 3].entries()) {
    const s = initial();
    setSkills(s, true);
    progress(s).levels.perfectAttendance = i + 1;
    for (let j = 1; j <= n; j++) {
      s.cue = { left: 1, track: "drum", prize: "", card: false };
      spinOnce(s);
      assert.equal(s.stamps, j < n ? null : 0);
      assert.equal(s.skills?.misses, j < n ? j : 0);
    }
  }
});

await test("月面着陸は到達時だけ残り3Gを加算する", () => {
  const climb = { stage: 5, games: 4, stock: 0, stay: 0, turn: null };
  const landing = { ...climb, turn: drawClimb(climb, 6, "miss", () => 0) };
  assert.equal(flyOn(landing, 6, { moonLanding: 1 }), 8);
  assert.equal(landing.stage, 6);
  landing.turn = drawClimb(landing, 8, "miss", highRoll);
  assert.equal(flyOn(landing, 8, { moonLanding: 1 }), 7);
});

await test("台移動は予約中に行えず、移動時は所持メダル、習得状況、累計を維持する", () => {
  const s = initial();
  s.games = 1200;
  s.since = 100;
  assert(!changeSeat(s, 7));
  setSkills(s, true);
  const next = changeSeat(s, 7)!;
  assert.equal(next.since, 0);
  assert.equal(next.games, 1200);
  assert.equal(next.coins, s.coins);
  assert.equal(restore(next).setting, 7);
  assert.equal(waitLeft(next, byId.moveSeat), 100);
  assert(useFlag(next, "flagBell"));
  assert(!changeSeat(next, 0));
  setSkills(next, false);
  assert.deepEqual(next.skills?.levels, {});
  assert.equal(next.skills?.flag, undefined);
});

await test("ステージ移動は他スキルなしで累計6,000Gから無料取得できる", () => {
  const s = initial();
  s.games = 5999;
  assert(!buy(s, "stageMove"));
  s.games++;
  const coins = s.coins;
  assert(buy(s, "stageMove"));
  assert.equal(s.coins, coins);
  assert(!buy(s, "stageMove"));
  progress(s).destination = "river";
  assert.equal(restore(s).skills?.destination, "river");
  assert.equal(resetSeat(s).skills?.destination, undefined);
  setSkills(s, false);
  assert.equal(s.skills?.destination, undefined);
  progress(s).destination = "river";
  assert.throws(() => restore(s));
});
