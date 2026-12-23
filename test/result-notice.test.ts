import assert from "node:assert/strict";
import test from "node:test";
import { borrow, initial, maxBet, start, stop } from "../src/engine/game.ts";
import type { Flag, GameState, Verdict } from "../src/engine/types.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { fixTalkDraw, malformed, snapshot } from "./support.ts";

const quiet = () => 0.99;
const reload = (s: GameState) => readTransfer(writeTransfer(snapshot(s))).s;
function play(s: GameState, flag: Flag) {
  assert(start(s, flag, quiet));
  for (const i of [2, 0, 1]) assert(stop(s, i));
}

// A notice is display-only. It cannot take a stake, edit an outcome, or
// let a failed start change the independently stored next announcement.
function held(s: GameState, verdict: Verdict) {
  assert.deepEqual(s.verdict, verdict);
  s.coins = 3;
  const { games, totalIn, totalOut, hits, loan } = s;
  assert(start(s, "miss", quiet));
  assert.equal(s.resultNotice, s.spin?.verdict);
  assert.deepEqual(s.resultNotice, verdict);
  assert.equal(s.bonusNotice, null);
  const first = structuredClone(s.spin);
  assert(!start(s, "strong", () => assert.fail("busy")));
  assert.deepEqual(s.spin, first);
  for (const index of [1, 2, 0]) {
    s = reload(s);
    assert.equal(s.resultNotice, s.spin?.verdict);
    assert(stop(s, index));
    assert.deepEqual(s.resultNotice, verdict);
  }
  s = reload(s);
  assert.equal(s.games, games + 1);
  assert.equal(s.hits, hits);
  assert.equal(s.totalOut, totalOut);
  assert.equal(s.totalIn, totalIn + 3);
  assert.equal(s.verdict, null);
  assert.equal(s.coins, 0);
  assert(!start(s, "miss", () => assert.fail("credit")));
  assert(!maxBet(s));
  assert.deepEqual(s.resultNotice, verdict);
  borrow(s);
  assert.equal(s.loan, loan + 500);
  s = reload(s);
  assert.deepEqual(s.resultNotice, verdict);
  assert(maxBet(s));
  s = reload(s);
  assert.deepEqual(s.resultNotice, verdict);
  assert.equal(s.coins, 497);
  assert(start(s, "miss", quiet));
  assert.equal(s.resultNotice, null);
  assert.equal(s.spin?.verdict, undefined);
  assert.equal(s.totalIn, totalIn + 6);
  assert.equal(s.coins, 497);
  assert.equal(s.games, games + 1);
}

await test("全セッションの突入・最終失敗・上位AT復帰を各停止、貸出、BET、復元後も保持", () => {
  for (const kind of ["cz", "high", "extra"] as const) {
    const s = initial();
    play(s, kind);
    held(reload(s), { won: true, kind, clip: "session" });
    const failed = reload(s);
    const rounds = failed.left + 2;
    for (let i = 0; i < rounds; i++) play(failed, "miss");
    held(failed, { won: false, kind });
    if (kind === "extra") {
      play(s, "miss");
      for (let i = 0; i < 4; i++) play(s, "strong");
      assert(s.verdict?.won && s.verdict.session?.kind === "extra");
      held(s, {
        won: true,
        kind: "upper",
        clip: "live",
        session: structuredClone(s.verdict.session),
      });
    }
  }
});

await test("楽曲の成功・失敗・8G失敗から後半へ続く札も次の有効レバーまで表示", () => {
  for (const flag of ["practice8", "fail8", "retry16"] as const) {
    const s = initial();
    play(s, flag);
    for (let i = 0; i < 11; i++) play(s, "miss");
    if (flag === "practice8")
      held(s, { won: true, kind: "cz", clip: "session" });
    else if (flag === "fail8") held(s, { won: false, kind: "song" });
    else held(s, { won: false, kind: "song", continued: true });
  }
});

await test("STの全演目の成否を保持。当選はLIVE JUDGEの専用確認画面のみ", () => {
  for (const story of ["count", "answer", "unison"] as const)
    for (const won of [false, true]) {
      const s = initial();
      s.mode = "rush";
      s.left = 5;
      s.phase = "st";
      const move = ({ count: 1, answer: 2, unison: 3 } as const)[story];
      s.hold = {
        left: 1,
        part: 0,
        story,
        total: 4,
        peak: 4,
        move,
        ...(won ? { right: { floor: "bonus" } } : {}),
      };
      play(s, "miss");
      if (!won) {
        held(s, { won: false, kind: "hold", story, rim: 4, move });
        continue;
      }
      play(s, "miss");
      const after = reload(s);
      assert.equal(after.resultNotice, null);
      assert.deepEqual(after.bonusNotice, {
        won: true,
        kind: "judge",
        clip: "bonus",
        story,
        rim: 4,
        move,
      });
    }
});

await test("セッション突入画と最終パートのボーナス当選を別に保持し、直後の発表で入れ替える", () => {
  const s = initial();
  play(s, "cz");
  play(s, "strong");
  assert.deepEqual(s.resultNotice, { won: true, kind: "cz", clip: "session" });
  assert.equal(s.left, 8);
  assert.equal(s.run, undefined);
  play(s, "strong");
  for (let i = 0; i < 3; i++) play(s, "miss");
  const shown = null;
  const t = reload(s);
  assert.deepEqual(t.resultNotice, shown);
  assert(s.verdict?.won && s.verdict.session?.kind === "cz");
  assert.deepEqual(t.verdict, {
    won: true,
    kind: "opening",
    clip: "live",
    session: s.verdict.session,
  });
  assert.equal(t.bonusNotice, null);
  assert.equal(t.left, 100);
  assert.equal(t.at, 1);
  assert(maxBet(t));
  const u = reload(t);
  assert.deepEqual(u.resultNotice, shown);
  assert(start(u, "bell", quiet));
  assert.equal(u.resultNotice, null);
  assert.equal(u.bonusNotice?.kind, "opening");
  assert.equal(u.bonusNotice, u.spin?.verdict);
  assert.equal(u.verdict, null);
  assert.equal(u.totalIn, 21);
  assert.equal(u.games, 6);
  assert.equal(u.at, 1);
});

await test("回転中は表示済みの判定から復元。終了後は保存済みの表示を使う", () => {
  const s = initial();
  play(s, "high");
  assert(start(s, "miss", quiet));
  assert(stop(s, 0));
  const t = reload(s);
  assert.equal(t.resultNotice, t.spin?.verdict);
  assert.equal(t.resultNotice?.kind, "high");
  assert(stop(t, 1));
  assert(stop(t, 2));
  t.resultNotice = null;
  assert.equal(reload(t).resultNotice, null);
  const normal = reload(t);
  for (const item of [
    null,
    1,
    [],
    { kind: "constructor", won: false },
    { won: true, kind: "upper", clip: "session" },
    { won: false, kind: "opening" },
    { won: true, kind: "blue", clip: "blue" },
    { won: true, kind: "cz", clip: "<img>" },
  ]) {
    const bad = { ...normal, resultNotice: item };
    const safe = readTransfer(malformed({ ...snapshot(normal), s: bad })).s;
    assert.deepEqual(safe, normal);
  }
});

await test("結果の表示有無で次の抽選や乱数消費、実績、払い出しは変わらない", () => {
  const a = initial();
  play(a, "high");
  play(a, "miss");
  assert(a.resultNotice);
  const b = reload(a);
  b.resultNotice = null;
  const calls = [0, 0];
  for (const [index, s] of [a, b].entries()) {
    const draw = fixTalkDraw(0);
    assert(
      start(s, "", () => {
        calls[index]++;
        return 0.21;
      }),
    );
    for (const i of [0, 1, 2]) assert(stop(s, i));
    draw.restore();
  }
  assert.equal(calls[0], calls[1]);
  assert.deepEqual(a, b);
});

await test("楽曲失敗で始まったスタンプを、次のリプレイで1個進んでも同じ文言で復元する", () => {
  for (const card of [false, true]) {
    const s = initial();
    s.cue = { left: 1, track: "drum", prize: "", card };
    s.stamps = card ? null : 0;
    play(s, "miss");
    const expected = {
      won: false,
      kind: "song",
      ...(card ? { stamp: true } : {}),
    };
    assert.deepEqual(s.verdict, expected);
    assert.equal(s.stamps, 0);
    const t = reload(s);
    play(t, "replay");
    assert.deepEqual(t.resultNotice, expected);
    assert.equal(t.stamps, 1);
    const next = reload(t);
    assert.deepEqual(next.resultNotice, expected);
    assert(start(next, "miss", quiet));
    assert.equal(next.resultNotice, null);
    assert.equal(next.totalIn, t.totalIn);
  }
});
