import test from "node:test";
import assert from "node:assert/strict";
import { borrow, initial, maxBet, start, stop } from "../src/engine/game.ts";
import {
  land,
  revealDistance,
  revealPositions,
  stopCount,
  symbolAt,
  wrap,
} from "../src/engine/reels.ts";
import { tapNote } from "../src/engine/attack.ts";
import type { Flag, GameState, Verdict } from "../src/engine/types.ts";
import { malformed, snapshot } from "./support.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";

const restore = (s: GameState) => readTransfer(writeTransfer(snapshot(s))).s;
function finish(s: GameState) {
  assert(s.spin);
  const spin = s.spin;
  for (const i of spin.nav ?? [2, 0, 1]) {
    if (spin.stopped.includes(i)) continue;
    // Keep the physical stop before settlement for an independent comparison.
    const actual = structuredClone(s);
    land(actual, i);
    assert(stop(s, i));
    assert.deepEqual(s.positions, actual.positions);
    assert.deepEqual(s.centers, actual.centers);
    if (s.spin) assert.equal(s.verdict, null);
  }
  return spin;
}
function play(s: GameState, flag: Flag, rate = 0.99) {
  assert(start(s, flag, () => rate));
  assert.equal(s.verdict, null);
  return finish(s);
}
await test("CZ・ボーナス・ST予告は左右とも赤7・セッション柄・赤7。実入賞は別の出目と払い出し", () => {
  for (const flag of ["cz", "bonus", "hold"] as const) {
    const s = initial();
    if (flag === "hold") {
      s.mode = "rush";
      s.phase = "st";
      s.left = 10;
    }
    play(s, flag);
    const out = s.totalOut;
    assert(start(s, "chance", () => 0.99));
    assert.deepEqual(s.positions, [7, 2, 7]);
    assert.deepEqual(s.centers, [7, 7, 7]);
    for (const i of [0, 2]) {
      const column = [-1, 0, 1].map((row) => symbolAt(i, s.positions[i], row));
      assert.deepEqual(column, [0, 7, 0]);
    }
    assert.equal(s.totalOut, out);
    finish(s);
    assert.deepEqual(s.positions, [15, 0, 2]);
    assert.equal(s.pay, 1);
  }
});
await test("第3停止を維持し、確定した特典だけを次のレバーへ渡す", () => {
  const cases: [Flag, Verdict["kind"] | null][] = [
    ["miss", null],
    ["bell", null],
    ["replay", null],
    ["common", null],
    ["boost", null],
    ["practice8", null],
    ["chance", null],
    ["strong", null],
    ["cherry", null],
    ["melon", null],
    ["reverse", "cz"],
    ["hold", null],
    ["legend", "legend"],
    ["finale", null],
    ["middleCherry", "opening"],
    ["prelude", null],
    ["songGuitar", null],
    ["songDrum", null],
    ["songDuo", null],
    ["cz", "cz"],
    ["high", "high"],
    ["extra", "extra"],
    ["at", "opening"],
    ["top", "opening"],
    ["bonus", "bonus"],
    ["double", "double"],
    ["countdown", "double"],
    ["episode", "episode"],
    ["blue", "blue"],
    ["premium", "premium"],
  ];
  for (const [flag, expect] of cases) {
    const s = initial();
    play(s, flag);
    assert.equal(s.verdict?.kind ?? null, expect, flag);
    assert.equal(s.verdict?.won ?? false, !!expect, flag);
    const saved = restore(s);
    assert.deepEqual(saved.positions, s.positions);
    assert.deepEqual(saved.verdict, s.verdict);
    assert(start(saved, "bell", () => 0.2));
    assert.equal(saved.verdict, null);
    const align = expect || flag === "hold";
    assert.deepEqual(saved.positions, align ? revealPositions() : s.positions);
    if (align) assert.deepEqual(saved.centers, [7, 7, 7]);
    assert.deepEqual(saved.spin?.verdict ?? null, s.verdict);
    assert.deepEqual(
      saved.centers,
      saved.positions.map((p, i) => symbolAt(i, p)),
    );
    assert.equal(saved.games, 1);
  }
});
await test("8G・16G・再挑戦でも、曲の成功と失敗を次レバーへ渡しCZ突入時だけ逆回転", () => {
  for (const flag of [
    "practice8",
    "practice16",
    "retry16",
    "fail8",
    "fail16",
  ] as const) {
    const s = initial();
    play(s, flag);
    const at: number[] = [];
    for (let g = 1; s.cue && g <= 22; g++) {
      play(s, "miss");
      if (s.verdict?.won) at.push(g);
      if (s.verdict && !s.verdict.won) {
        assert.equal(s.verdict.kind, "song");
        assert.equal(g, flag === "fail16" ? 19 : 11);
        assert.equal(!!s.verdict.continued, flag === "retry16");
        const t = restore(s);
        assert.deepEqual(t.verdict, s.verdict);
        assert(start(t, "miss", () => 0.99));
        assert.deepEqual(t.spin?.verdict, s.verdict);
        assert.deepEqual(t.positions, s.positions);
        assert.deepEqual(restore(t).spin, t.spin);
      }
    }
    const cues = {
      practice8: [11],
      practice16: [19],
      retry16: [22],
      fail8: [],
      fail16: [],
    };
    assert.deepEqual(at, cues[flag], flag);
    assert.equal(s.mode, flag.startsWith("fail") ? "normal" : "cz");
  }
});
await test("練習は逆回転なし。前半STの外れ演目も初回レバーにだけセッション柄を揃える", () => {
  const s = initial();
  play(s, "boost");
  play(s, "cherry", 0.4);
  assert.equal(s.cue?.prize, "");
  assert.equal(s.verdict, null);
  play(s, "strong", 0.1);
  assert.equal(s.cue?.prize, "cz");
  assert.equal(s.verdict, null);
  const t = initial();
  t.mode = "rush";
  t.phase = "main";
  t.left = 11;
  play(t, "replay", 0.3);
  assert.equal(t.hold?.prize, "");
  assert.equal(t.verdict, null);
  const story = t.hold?.story;
  assert(story && t.hold?.total);
  const total = t.hold.total;
  for (let i = 0; i < total; i++) {
    const before = t.positions.slice();
    assert(start(t, i === 0 ? "replay" : "miss", () => 0.5));
    assert.deepEqual(t.positions, i ? before : revealPositions());
    finish(t);
    if (i + 1 !== total) assert.equal(t.verdict, null);
  }
  assert.equal(t.left, 10);
  assert.deepEqual(t.verdict, { won: false, kind: "hold", story });
  assert.deepEqual(restore(t).verdict, t.verdict);
});
await test("PUSH、貸し出し、BETで未消費の予約を維持。回転再開で再抽選も再予約もしない", () => {
  const s = initial();
  s.coins = 3;
  play(s, "blue");
  const t = restore(s);
  assert(!start(t, "miss"));
  assert(!maxBet(t));
  assert.equal(t.coins, 0);
  assert.equal(t.verdict?.kind, "blue");
  assert.equal(t.attack?.step, 0);
  borrow(t);
  assert.equal(t.coins, 500);
  assert.equal(t.loan, 500);
  assert(maxBet(t));
  assert.equal(t.verdict?.kind, "blue");
  const u = restore(t);
  let calls = 0;
  assert(
    start(u, "bell", () => {
      calls++;
      return 0.4;
    }),
  );
  const comparison = restore(t);
  comparison.verdict = null;
  comparison.attack = null;
  let required = 0;
  assert(
    start(comparison, "bell", () => {
      required++;
      return 0.4;
    }),
  );
  assert.equal(calls, required);
  assert.deepEqual(u.spin, { ...comparison.spin, verdict: t.verdict });
  assert.equal(u.verdict, null);
  assert.equal(u.coins, 497);
  assert.equal(u.totalIn, 6);
  assert.deepEqual(u.centers, [7, 7, 7]);
  assert(tapNote(u) >= 50);
  const saved = restore(u);
  assert.deepEqual(saved.spin, u.spin);
  assert.deepEqual(saved.attack, u.attack);
  assert.equal(saved.attack?.step, 1);
  assert(tapNote(saved) >= 50);
  assert.equal(saved.verdict, null);
  assert(!start(saved, "miss"));
  assert(saved.spin?.nav);
  const i = saved.spin.nav[0];
  assert(stop(saved, i));
  assert(!stop(saved, i));
  assert.equal(saved.attack, null);
  assert.equal(saved.left, u.left);
  const v = restore(saved);
  assert.deepEqual(v.spin?.stopped, [i]);
  assert.equal(v.verdict, null);
  finish(v);
  assert.equal(v.games, 2);
  assert.equal(v.hits, 1);
  assert.equal(v.pay, 15);
  assert.equal(v.coins, 512);
  assert.equal(v.totalIn, 6);
  assert.equal(v.verdict, null);
});
await test("旧セーブの停止途中から予約し、決済済みの7揃いや不正な値は再予約しない", () => {
  const s = initial();
  assert(start(s, "blue"));
  assert(stop(s, 1));
  assert(stop(s, 0));
  Reflect.deleteProperty(s, "verdict");
  const t = readTransfer(malformed(snapshot(s))).s;
  assert.equal(t.verdict, null);
  finish(t);
  assert.deepEqual(t.verdict, { won: true, kind: "blue", clip: "blue" });
  const old = {
    ...t,
    positions: [1, 17, 16],
    centers: [3, 3, 3],
    lastRole: "blue",
  };
  for (const verdict of [
    undefined,
    "",
    1,
    {},
    ["blue"],
    "toString",
    "constructor",
    { won: true, kind: "blue", clip: "bonus" },
    { won: false, kind: "cz" },
    { won: true, kind: "opening", clip: "live" },
  ]) {
    const saved = readTransfer(
      malformed({ s: { ...old, verdict }, sound: true, levels: {} }),
    ).s;
    assert.equal(saved.verdict, null);
    assert.equal(saved.hits, 1);
    assert.equal(saved.games, 1);
    assert.deepEqual(saved.centers, [3, 3, 3]);
  }
  const running = initial();
  assert(start(running, "miss"));
  running.verdict = { won: true, kind: "bonus", clip: "bonus" };
  assert.equal(restore(running).verdict, null);
});

await test("セッション目の逆回転は全60組で1周以上、最短の追加距離で所定の3段へ着地", () => {
  assert.equal(stopCount, 20);
  for (const [reel, end] of revealPositions().entries()) {
    assert.equal(symbolAt(reel, end), 7);
    const seen = new Set<number>();
    for (let origin = 0; origin < stopCount; origin++) {
      const cells = revealDistance(origin, end);
      seen.add(cells);
      assert(cells >= 20 && cells <= 39);
      assert.equal((origin + cells) % 20, end);
      if (origin === end) assert.equal(cells, 20);
      if (end === wrap(origin + 1)) assert.equal(cells, 21);
      for (const row of [-1, 0, 1])
        assert.equal(
          symbolAt(reel, origin, cells + row),
          symbolAt(reel, end, row),
        );
    }
    assert.equal(seen.size, 20);
  }
});

await test("古い前兆・HOLDと開始済みの上位ATの予告を復元しない。停止中の旧フラグも捨てる", () => {
  for (const flag of [
    "practice8",
    "songDuo",
    "hold",
    "boost",
    "extra",
  ] as const) {
    const s = initial();
    play(s, flag);
    if (flag === "extra") {
      play(s, "strong");
      assert.deepEqual(s.verdict, { won: true, kind: "upper", clip: "live" });
      s.verdict = null; // The old client already presented its upper-RUSH win.
    }
    assert.equal(s.verdict, null);
    const legacy = structuredClone(s);
    Reflect.deleteProperty(legacy, "verdict");
    Reflect.set(legacy, "pendingReveal", "session");
    const t = restore(legacy);
    assert.deepEqual(t, s);
    assert(start(t, "miss", () => 0.99));
    assert.deepEqual(
      t.positions,
      flag === "hold" ? revealPositions() : s.positions,
    );
    assert.equal(t.spin?.verdict, undefined);
  }
  const s = initial();
  assert(start(s, "hold"));
  assert(stop(s, 2));
  Reflect.set(s.spin!, "reverse", true);
  const t = restore(s);
  assert(!Object.hasOwn(t.spin!, "reverse"));
  finish(t);
  assert.equal(t.verdict, null);
  assert(t.hold?.total);
  assert.equal(t.hold.left, t.hold.total);
  assert.equal(t.games, 1);
  assert.equal(t.totalIn, 3);
});

await test("DUAL DRIVEは新しい当選時に1回。7Gの加算・払い出しへの切替・上位復活では予約しない", () => {
  const s = initial();
  play(s, "middleCherry", 0.02);
  assert.equal(s.verdict?.kind, "legend");
  assert.equal(s.hits, 1);
  play(s, "miss");
  assert.equal(s.bonusNotice?.kind, "legend");
  assert.equal(s.left, 7);
  for (let i = 0; i < 7; i++) {
    play(s, "bell", 0.1);
    assert.equal(s.verdict, null);
  }
  assert.equal(s.mode, "bonus");
  assert.equal(s.bonusType, "legend");
  s.left = 15;
  const end = restore(s);
  play(end, "bell");
  assert.equal(end.mode, "rush");
  assert.equal(end.lastClip, "encore");
  assert.equal(end.verdict, null);
  play(s, "bell", 0.01);
  assert.equal(s.mode, "legend");
  assert.equal(s.hits, 2);
  assert.equal(s.verdict?.kind, "legend");
});

await test("CZ終了の失敗を通常・超・上位で区別。通常の途中ハズレは告知しない", () => {
  for (const kind of ["cz", "high", "extra"] as const) {
    const s = initial();
    play(s, kind);
    while (s.left > 1) {
      play(s, "miss");
      assert.equal(s.verdict, null);
    }
    play(s, "miss");
    const t = restore(s);
    assert.deepEqual(t.verdict, { won: false, kind });
    const saved = structuredClone(t.positions);
    assert(start(t, "miss", () => 0.99));
    assert.deepEqual(t.positions, saved);
    assert.deepEqual(t.spin?.verdict, s.verdict);
    finish(t);
    assert.equal(t.verdict, null);
  }
});

await test("旧セーブの未消費告知は当選結果と照合し、次のレバーで1回だけセッション柄を揃える", () => {
  for (const [flag, old] of [
    ["cz", "session"],
    ["bonus", "red"],
    ["double", "double"],
    ["blue", "blue"],
  ] as const) {
    const s = initial();
    play(s, flag);
    const result = s.verdict;
    Reflect.deleteProperty(s, "verdict");
    Reflect.set(s, "pendingReveal", old === "session" ? "red" : "session");
    assert.equal(restore(s).verdict, null);
    Reflect.set(s, "pendingReveal", old);
    const t = restore(s);
    assert.deepEqual(t.verdict, result);
    assert(start(t, "miss", () => 0.9));
    assert.deepEqual(t.centers, [7, 7, 7]);
    const u = restore(t);
    assert.deepEqual(u.spin?.verdict, result);
    assert.equal(u.verdict, null);
    finish(u);
    assert.equal(u.verdict, null);
  }
});

await test("上位CZからのAT直行は成功絵だけ。DUAL当選だけがセッション柄を揃える", () => {
  for (const role of ["strong", "middleCherry"] as const) {
    const s = initial();
    play(s, "extra");
    play(s, role);
    const t = restore(s);
    const dual = role === "middleCherry";
    assert.deepEqual(
      t.verdict,
      dual
        ? { won: true, kind: "legend", clip: "legend" }
        : { won: true, kind: "upper", clip: "live" },
    );
    assert(start(t, "miss", () => 0.98));
    assert.deepEqual(t.positions, dual ? revealPositions() : s.positions);
    assert.deepEqual(t.spin?.verdict, s.verdict);
    assert.deepEqual(restore(t).spin, t.spin);
    assert.equal(t.verdict, null);
    finish(t);
    assert.equal(t.verdict, null);
  }
});
