import test from "node:test";
import assert from "node:assert/strict";
import { initial, start, stop } from "../src/engine/game.ts";
import { passage } from "../src/engine/normal.ts";
import { prepareCZ, sessionDraw } from "../src/engine/session-cz.ts";
import type { CZPreset } from "../src/engine/session-cz.ts";
import type { GameState, Party, Role } from "../src/engine/types.ts";
import { storyBeat } from "../src/play-lines.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { malformed, snapshot } from "./support.ts";

function session(kind: Party, left = 5): GameState {
  return {
    ...initial(),
    mode: kind === "extra" ? "extra" : "cz",
    high: kind === "high",
    left,
  };
}
const reload = (s: GameState) => readTransfer(writeTransfer(snapshot(s))).s;
const noWin = () => 0.99;
function finish(s: GameState) {
  for (const i of [2, 0, 1])
    if (!s.spin!.stopped.includes(i)) assert(stop(s, i));
}
function play(s: GameState, role: Role) {
  assert(start(s, role, noWin));
  const spin = s.spin!;
  finish(s);
  return spin;
}
const preset: CZPreset = {
  kind: "cz",
  game: 1,
  result: "auto",
  lock: "auto",
  actor: "auto",
  color: "auto",
};

await test("通常・超・上位の役別当選率の境界と非入賞ベルの既存値を維持", () => {
  for (const [kind, role, rate] of [
    ["cz", "replay", 0.004],
    ["cz", "bell", 0.078],
    ["cz", "miss", 0.076],
    ["high", "replay", 0.156],
    ["high", "bell", 0.156],
    ["high", "miss", 0.161],
    ["extra", "replay", 0.25],
    ["extra", "bell", 0.047],
    ["extra", "miss", 0.047],
  ] as const) {
    const s = session(kind);
    assert.equal(
      passage(s, role, () => rate - 0.000001),
      "pass",
    );
    assert.equal(
      passage(s, role, () => rate),
      "",
    );
  }
  const six = session("cz");
  six.setting = 6;
  assert.equal(
    passage(six, "miss", () => 0.077349),
    "pass",
  );
  assert.equal(
    passage(six, "miss", () => 0.07735),
    "",
  );
  for (const role of ["cherry", "melon", "chance"] as const) {
    assert.equal(passage(session("high"), role, noWin), "pass");
    for (const [kind, rate] of [
      ["cz", 0.551],
      ["extra", 0.5],
    ] as const) {
      assert.equal(
        passage(session(kind), role, () => rate - 0.000001),
        "pass",
      );
      assert.equal(
        passage(session(kind), role, () => rate),
        "",
      );
      assert.equal(passage(session(kind, 1), role, noWin), "pass");
    }
  }
});

await test("上位の復活抽選は最終Gで通常抽選に落ちたときだけ1回", () => {
  for (const [kind, left, roll, calls, success] of [
    ["cz", 1, 0, 1, false],
    ["extra", 2, 0, 1, false],
    ["extra", 1, 0.124999, 2, true],
    ["extra", 1, 0.125, 2, false],
  ] as const) {
    let count = 0;
    const outcome = sessionDraw(session(kind, left), "miss", () =>
      ++count === 1 ? 0.9 : roll,
    );
    assert.equal(count, calls);
    assert.equal(!!outcome.revive, success);
    assert.equal(outcome.event, success ? "pass" : "");
  }
  const s = session("extra", 1);
  s.passed = true;
  assert.equal(
    sessionDraw(s, "miss", () => assert.fail("既得当選の引き直し")).event,
    "pass",
  );
});

await test("全種類のCZで1G目から最終Gまで、当選したそのゲームで一度だけ報酬へ進む", () => {
  for (const kind of ["cz", "high", "extra"] as const) {
    const max = kind === "extra" ? 10 : 8;
    for (let g = 1; g <= max; g++) {
      const s = session(kind, max);
      for (let n = 1; n < g; n++) {
        play(s, "miss");
        assert.equal(s.left, max - n);
        assert.equal(s.mode, kind === "extra" ? "extra" : "cz");
        assert.equal(s.verdict, null);
      }
      const first = play(s, "strong");
      assert.equal(first.lock, 3);
      assert.equal(first.session?.reveal, "now");
      assert.equal(s.mode, kind === "extra" ? "rush" : "bonus");
      assert.equal(s.bonusType, kind === "extra" ? "" : "opening");
      assert.equal(s.left, kind === "extra" ? 50 : 100);
      assert.equal(s.upper, kind === "extra");
      assert.equal(s.games, g);
      assert.equal(s.coins, 500 - g * 3 + 1);
      assert.equal(s.verdict?.kind, kind === "extra" ? "upper" : "opening");
      assert.equal(s.movies.live, 1);
      const t = reload(s);
      assert(start(t, "bell", noWin));
      assert.equal(t.verdict, null);
      assert(t.spin);
      assert.deepEqual(t.spin.verdict, s.verdict);
      assert.deepEqual(t.centers, kind === "extra" ? s.centers : [7, 7, 7]);
      for (const i of t.spin.nav ?? [2, 0, 1]) stop(t, i);
      assert.equal(t.movies.live, 1);
      assert.equal(t.games, g + 1);
      assert.equal(t.left, kind === "extra" ? 49 : 85);
    }
  }
});

await test("ロックなしでもスイカ成立時に即移行し、途中復元と取りこぼしは払い出しだけに影響", () => {
  const base = session("cz", 3);
  const rolls = [0.2, 0.76, 0.8];
  assert(start(base, "melon", () => rolls.shift() ?? 0.99));
  assert.equal(base.spin!.event, "pass");
  assert.equal(base.spin!.lock, undefined);
  const won = reload(base);
  finish(won);
  assert.equal(won.pay, 5);
  assert(stop(base, 0, 0));
  const missed = reload(base);
  assert(stop(missed, 1, 0));
  assert(stop(missed, 2, 0));
  assert.equal(missed.pay, 0);
  assert.equal(won.coins - missed.coins, 5);
  for (const s of [reload(won), reload(missed)]) {
    assert.equal(s.bonusType, "opening");
    assert.equal(s.left, 100);
    assert.equal(s.at, 1);
    assert.deepEqual(s.verdict, { won: true, kind: "opening", clip: "live" });
    assert.equal(s.games, 1);
    assert.equal(s.meters[1].clearance, 1);
  }
});

await test("対象外の役は静か。白青、青緑の期待演出は外れ得る。2G続けて同じ奏者も保存", () => {
  for (const [kind, role] of [
    ["extra", "bell"],
    ["cz", "replay"],
    ["cz", "miss"],
  ] as const) {
    const s = session(kind);
    const values = [0.99];
    assert(start(s, role, () => values.shift() ?? 0));
    assert.equal(s.spin!.event, "");
    assert.equal(s.spin!.lock, undefined);
    assert.equal(storyBeat(s), undefined);
  }
  const s = session("cz");
  prepareCZ(s, {
    ...preset,
    result: "miss",
    lock: 2,
    color: "blue",
    actor: "M",
  });
  const miss = play(s, "bell");
  assert.equal(miss.session?.second, "blue");
  assert.equal(miss.session?.echo, false);
  const next = reload(s);
  assert(start(next, "strong", () => 0.5));
  assert.equal(next.spin!.session?.actor, "M");
  assert.equal(next.spin!.session?.echo, true);
  assert.deepEqual(reload(next).spin, next.spin);
  finish(next);
  assert.equal(next.bonusType, "opening");
  assert.equal(next.left, 100);
  for (const r of [0, 0.9]) {
    const failed = session("cz", 1);
    const rolls = [0.9, 0.1];
    assert(start(failed, "bell", () => rolls.shift() ?? r));
    assert.equal(failed.spin!.lock, 2);
    assert.equal(failed.spin!.session?.first, r ? "blue" : "white");
    assert.equal(failed.spin!.session?.second, r ? "green" : "blue");
  }
});

await test("ローカル指定は次のレバーだけ。保存した復活演出を破損させたら拒否する", () => {
  const s = initial();
  prepareCZ(s, { ...preset, result: "revive" });
  assert(start(s, "miss", noWin));
  assert.equal(s.mode, "extra");
  assert.equal(s.left, 1);
  assert.equal(s.spin!.session?.reveal, "revive");
  assert.equal(s.spin!.lock, 3);
  const broken = JSON.parse(writeTransfer(snapshot(s))).data;
  broken.s.spin.session.first = "rainbow";
  assert.throws(() => readTransfer(malformed(broken)));
  broken.s.spin.session.first = "blue";
  broken.s.left = 2;
  assert.throws(
    () => readTransfer(malformed(broken)),
    /invalid session revival/,
  );
  broken.s.left = 1;
  broken.s.czAnnounced = true;
  assert.throws(() => readTransfer(malformed(broken)), /invalid session award/);
  broken.s.czAnnounced = false;
  broken.s.spin.session.reveal = "none";
  assert.throws(() => readTransfer(malformed(broken)), /invalid spin/);
  const saved = reload(s);
  finish(saved);
  assert.equal(saved.mode, "rush");
  assert.equal(saved.upper, true);
  assert.match(saved.message, /復活/);
  const next = play(saved, "miss");
  assert.equal(next.lock, undefined);
  assert.equal(saved.left, 49);
  assert.equal(saved.top, 1);
});

await test("上位CZの成功から特化ゾーンに昇格しても当該Gの小役を上書きしない", () => {
  const s = session("extra", 1);
  const rolls = [0.2, 0, 0.01];
  assert(start(s, "", () => rolls.shift() ?? 0.9));
  assert.equal(s.spin!.role, "bell");
  assert.equal(s.spin!.event, "legend");
  finish(s);
  assert.equal(s.pay, 15);
  assert.equal(s.mode, "legend");
  assert.equal(s.left, 7);
});
