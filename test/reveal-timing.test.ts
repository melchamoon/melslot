import assert from "node:assert/strict";
import test from "node:test";
import { initial, start, stop, maxBet } from "../src/engine/game.ts";
import { livePointLimit } from "../src/engine/live-points.ts";
import { revealPositions, stopCount, symbolAt } from "../src/engine/reels.ts";
import { decideJudge, openJudge } from "../src/engine/live-judge.ts";
import type { Flag, GameState, JudgeKind } from "../src/engine/types.ts";
import { leverAccent, reverseMoves, startsSet } from "../src/reveal-timing.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { enterBonus, snapshot } from "./support.ts";

function travel(frame: { transform: string }) {
  const m = /^translateY\((-?[\d.]+)%\)$/.exec(frame.transform);
  assert(m);
  if (m[1] === "0") return 0;
  return Math.round(((-Number(m[1]) * 3) / 100) * 1000) / 1000;
}

await test("逆回転は当選音の2秒で全3本を中段のセッション柄へ。全60起点で4.5周以上、先に止まらない", () => {
  for (let origin = 0; origin < stopCount; origin++) {
    const from = [origin, (origin + 1) % stopCount, (origin + 4) % stopCount];
    const bonus = reverseMoves(from, "bonus");
    assert.deepEqual(
      bonus.map((m) => m.end),
      revealPositions(),
    );
    for (const [
      i,
      { cells, frames, duration, travel: distance },
    ] of bonus.entries()) {
      assert.equal(duration, 2000);
      assert(distance >= 90 && distance <= 109);
      assert(cells >= stopCount && cells < stopCount * 2);
      assert.equal(symbolAt(i, from[i], cells), 7);
      const positions = frames.map(travel);
      assert.equal(positions[0], 0);
      assert.equal(positions.at(-1), cells);
      for (let j = 1; j < positions.length; j++) {
        if (frames[j].offset === frames[j - 1].offset) {
          assert.deepEqual(positions.slice(j - 1, j + 1), [stopCount, 0]);
        } else assert(positions[j] > positions[j - 1]);
      }
    }
  }
});
await test("通常セッションとSTの物語は4周以上・最後が1.68秒・交互の停止順", () => {
  for (const from of [
    [1, 3, 6],
    [6, 0, 8],
  ]) {
    const session = reverseMoves(from, "session");
    assert.deepEqual(session, reverseMoves(from, "chance"));
    assert.deepEqual(
      session.map((m) => m.duration),
      from[0] === 1 ? [1590, 1680, 1500] : [1590, 1500, 1680],
    );
    for (const { cells, frames, travel: distance } of session) {
      assert(distance >= 80 && distance < 120);
      const rebound = travel(frames.at(-2)!);
      assert(rebound > cells && rebound < cells + 1);
      assert.equal(travel(frames.at(-1)!), cells);
    }
  }
});

function lever(s: GameState, flag: Flag, rate = 0.98) {
  const priorBonus = s.bonusResult;
  assert(start(s, flag, () => rate));
  return leverAccent(s, priorBonus);
}
function finish(s: GameState) {
  assert(s.spin);
  for (const reel of s.spin.nav ?? [2, 1, 0]) {
    assert(stop(s, reel));
    assert.equal(leverAccent(s), undefined);
  }
}
function reload(s: GameState) {
  return readTransfer(writeTransfer(snapshot(s))).s;
}
// A winning cherry story in a RUSH, then the card and LIVE JUDGE.
// Returns the accent of the story's first lever.
function story(s: GameState, kind: JudgeKind) {
  const accent = lever(s, "cherry", 0.2);
  finish(s);
  while (s.hold) {
    assert.equal(lever(s, "miss"), undefined);
    finish(s);
  }
  assert.equal(s.verdict?.kind, "judge");
  assert.equal(lever(s, "common"), "jackpot");
  finish(s);
  assert(openJudge(s));
  // A high roll keeps a floored W from turning blue when red is requested.
  assert(decideJudge(s, () => 0.99, kind));
  return accent;
}

await test("和楽器の成功告知を精算した次のレバーで前半STが開演する", () => {
  for (const award of ["at", "top", "legend", "cz", "high", "extra"] as const) {
    const s = initial();
    assert.equal(lever(s, award), undefined);
    finish(s);
    const t = reload(s);
    assert(maxBet(t));
    assert.equal(leverAccent(t), undefined);
    const jackpot = !["cz", "high", "extra"].includes(award);
    assert.equal(lever(t, "common"), jackpot ? "jackpot" : undefined);
    assert.equal(start(t, "common"), false);
    finish(t);
    const u = reload(t);
    if (award === "extra") {
      assert.equal(lever(u, "strong"), undefined);
      finish(u);
      for (let i = 0; i < 3; i++) {
        lever(u, "miss");
        finish(u);
      }
      assert.equal(u.verdict?.kind, "upper");
    }
    if (award === "legend") {
      assert(openJudge(u));
      assert(decideJudge(u));
      assert.equal(lever(u, "miss"), undefined);
      continue;
    }
    const upper = award === "extra";
    assert.equal(lever(u, "common"), upper ? "jackpot" : undefined);
    const live = upper ? reload(u) : u;
    finish(live);
    if (upper) {
      assert.equal(live.left, 50);
      assert.equal(lever(live, "miss"), "stEntry");
      finish(live);
      assert.equal(live.left, 49);
    }
    assert.equal(lever(live, "miss"), undefined);
  }
});

await test("LIVE JUDGEを始めるレバーと7を決めるレバーに、告知や開演の音を重ねない", () => {
  for (const kind of ["bonus", "double", "blue"] as const) {
    const s = initial();
    assert.equal(lever(s, "judge"), undefined);
    finish(s);
    assert.equal(lever(s, "common"), "jackpot");
    finish(s);
    const next = reload(s);
    assert(!maxBet(next));
    assert(openJudge(next));
    assert.equal(leverAccent(next), undefined);
    assert.equal(start(next, "common"), false);
    assert.equal(next.judge?.step, "ready");
    assert(decideJudge(next, Math.random, kind));
    assert.equal(next.judge?.kind, kind);
    assert.equal(leverAccent(next), undefined);
    assert.equal(leverAccent(reload(next)), undefined);
  }
});

await test("前半ST最終→アンコールST。発展して残り10Gを保つ間は復元しても突入音なし", () => {
  const s: GameState = { ...initial(), mode: "rush", phase: "main", left: 1 };
  assert.equal(lever(s, "miss"), undefined);
  finish(s);
  assert.equal(s.phase, "st");
  assert.equal(s.left, 10);
  assert(maxBet(s));
  let t = reload(s);
  assert.equal(lever(t, "replay", 0.3), "stEntry");
  finish(t);
  assert(t.hold && !t.hold.right);
  while (t.hold) {
    t = reload(t);
    assert.equal(t.left, 10);
    assert.equal(lever(t, "miss"), undefined);
    finish(t);
  }
  // The failure card's game still belongs to the story.
  assert.equal(t.left, 10);
  assert.equal(lever(t, "miss"), undefined);
  finish(t);
  assert.equal(t.left, 9);
  assert.equal(lever(t, "miss"), undefined);
  finish(t);
});

await test("上位のSTでボーナスを消化すると新しい10Gの最初のレバーで再び突入音", () => {
  const s: GameState = {
    ...initial(),
    mode: "rush",
    phase: "main",
    left: 1,
    upper: true,
  };
  lever(s, "miss");
  finish(s);
  // An upper RUSH floors the seven at W.
  assert.equal(story(s, "double"), "stEntry");
  for (let count = 0; s.mode === "bonus" && count < 20; count++) {
    assert.equal(lever(s, "bell"), undefined);
    finish(s);
  }
  assert.equal(s.mode, "rush");
  assert.equal(s.phase, "st");
  assert.equal(s.left, 10);
  assert(s.bonusResult);
  assert.equal(lever(s, "miss"), "stEntry");
  finish(s);
  assert.equal(lever(s, "miss"), undefined);
});

function collect(s: GameState) {
  for (let i = 0; i < 20 && s.mode === "bonus"; i++) {
    const opening = !!s.verdict;
    assert.equal(lever(s, "bell"), opening ? "jackpot" : undefined);
    finish(s);
  }
  assert.equal(s.mode, "rush");
  assert(s.bonusResult);
}

await test("ST復帰時に中段チェリーが成立してもストックを放出しても突入音を鳴らさない", () => {
  for (const stock of [false, true]) {
    const s = enterBonus(initial(), "bonus");
    if (stock) {
      s.points = livePointLimit;
      lever(s, "middleCherry");
      finish(s);
      assert.equal(s.cherryStock, 1);
    }
    collect(s);
    assert(maxBet(s));
    const t = reload(s);
    assert.equal(lever(t, stock ? "miss" : "middleCherry"), undefined);
    assert.equal(t.parody?.id, "shinken");
    assert.equal(t.cherryStock, undefined);
  }
});

await test("プロローグ後の初回・上位STとボーナス後の前半ST再開は最初のレバーで一度だけ鳴る", () => {
  for (const flag of ["at", "top"] as const) {
    const s = initial();
    assert.equal(lever(s, flag), undefined);
    finish(s);
    collect(s);
    assert.equal(s.phase, flag === "at" ? "intro" : "main");
    assert.equal(s.left, flag === "at" ? 20 : 50);
    assert(maxBet(s));
    const t = reload(s);
    assert.equal(leverAccent(t), undefined);
    assert.equal(lever(t, "miss"), "stEntry");
    const u = reload(t);
    assert.equal(start(u, "miss"), false);
    finish(u);
    assert.equal(story(u, "bonus"), undefined);
    collect(u);
    assert.equal(u.phase, "main");
    assert.equal(u.left, flag === "at" ? 50 : 48);
    assert.equal(lever(u, "miss"), "stEntry");
    finish(u);
    assert.equal(lever(u, "miss"), undefined);
  }
});

await test("初回・前半STの最初の1Gで物語へ。満タンのまま連続するレバーで鳴らし直さない", () => {
  for (const phase of ["intro", "main"] as const) {
    const left = phase === "intro" ? 20 : 50;
    let s: GameState = { ...initial(), mode: "rush", phase, left };
    assert.equal(lever(s, "replay", 0.3), "stEntry");
    finish(s);
    assert(s.hold?.story);
    while (s.hold) {
      s = reload(s);
      assert.equal(s.left, left);
      assert.equal(lever(s, "miss"), undefined);
      finish(s);
    }
    assert.equal(s.left, left);
    assert.equal(lever(s, "miss"), undefined);
    finish(s);
    assert.equal(s.left, left - 1);
    assert.equal(lever(s, "miss"), undefined);
  }
});
await test("上位STの1000pt復活は新しい50G。BETや途中の20G・10Gと区別", () => {
  for (const phase of ["st", "main"] as const) {
    const s: GameState = {
      ...initial(),
      mode: "rush",
      phase,
      upper: true,
      points: 1000,
      left: 1,
    };
    assert.equal(lever(s, "miss"), undefined);
    finish(s);
    assert.equal(s.phase, "main");
    assert.equal(s.left, 50);
    assert.equal(s.points, 0);
    assert(maxBet(s));
    const t = reload(s);
    assert.equal(leverAccent(t), undefined);
    for (let left = 50; left > 0; left--) {
      assert.equal(t.left, left);
      assert.equal(lever(t, "miss"), left === 50 ? "stEntry" : undefined);
      finish(t);
    }
    assert.equal(lever(t, "miss"), "stEntry");
  }
});

await test("LIVE JUDGEから消化後のSTへ。残りGや上位によらず結果後に一度だけ開演音", () => {
  for (const [phase, left, upper, kind, next, remaining] of [
    ["intro", 6, false, "bonus", "main", 50],
    ["main", 36, false, "double", "main", 35],
    ["main", 23, true, "double", "main", 22],
    ["main", 9, false, "blue", "main", 8],
    ["main", 1, false, "bonus", "st", 10],
    ["st", 3, true, "double", "st", 10],
  ] as const) {
    const s: GameState = { ...initial(), mode: "rush", phase, left, upper };
    const play = (flag: Flag) => {
      const accent = lever(s, flag);
      finish(s);
      return accent;
    };
    lever(s, "strong", 0.99999);
    finish(s);
    assert.equal(s.hold?.total, 4);
    for (let i = 0; i < 4; i++) play("miss");
    assert.equal(play("miss"), "jackpot");
    assert(openJudge(s));
    assert(decideJudge(s, () => 0.98, kind));
    for (let i = 0; i < 90 && s.mode === "bonus"; i++)
      assert.equal(play("bell"), undefined);
    assert.equal(s.mode, "rush");
    assert.equal(s.phase, next);
    assert.equal(s.left, remaining);
    assert.equal(s.bonusResult?.kind, kind);
    assert(maxBet(s));
    const t = reload(s);
    assert.equal(leverAccent(t, t.bonusResult), undefined);
    assert.equal(lever(t, "miss"), "stEntry");
    assert.equal(startsSet(t), remaining === 50 || remaining === 10);
    assert.equal(t.bonusResult, null);
    assert.equal(t.left, remaining);
    const running = reload(t);
    assert.equal(running.bonusResult, null);
    if (!startsSet(running)) assert.equal(leverAccent(running), undefined);
    assert.equal(start(running), false);
    finish(running);
    assert.equal(running.left, remaining - 1);
    assert.equal(lever(running, "miss"), undefined);
  }
});

await test("DUAL BONUSの完走とフィナーレは新しいセット。次の当選や和楽器ではST音なし", () => {
  for (const path of ["legend", "finale", "extra"] as const) {
    const s = initial();
    if (path === "legend") {
      lever(s, "legend");
      finish(s);
    } else {
      enterBonus(s, "bonus");
      // The deciding lever of LIVE JUDGE settles only its own small role.
      lever(s, "miss");
      finish(s);
    }
    if (path === "legend") {
      assert.equal(lever(s, "common", 0.25), "jackpot");
      finish(s);
      assert(openJudge(s));
      assert(decideJudge(s));
      while (s.left) {
        assert.equal(lever(s, "common", 0.5), undefined);
        finish(s);
      }
      assert.equal(lever(s, "miss", 0.5), undefined);
      finish(s);
      assert.equal(s.mode, "bonus");
      assert.equal(s.bonusType, "legend");
      for (let i = 0; i < 200 && s.mode === "bonus"; i++) {
        lever(s, "bell");
        finish(s);
      }
    } else if (path === "extra") {
      Object.assign(s, { left: 10, phase: "st", resume: 10, points: 1000 });
      lever(s, "bell");
      finish(s);
    } else {
      lever(s, path);
      finish(s);
    }
    const t = reload(s);
    assert(t.bonusResult);
    const opens = path !== "extra";
    if (path === "finale") {
      assert.equal(t.mode, "finale");
      for (let i = 0; i < 10; i++) {
        assert.equal(lever(t, "miss"), undefined);
        finish(t);
      }
    } else assert.equal(t.mode, opens ? "rush" : "extra");
    assert.equal(lever(t, "miss"), opens ? "stEntry" : undefined);
    finish(t);
    assert.equal(lever(t, "miss"), undefined);
  }
});
