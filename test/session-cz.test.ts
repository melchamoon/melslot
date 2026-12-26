import test from "node:test";
import assert from "node:assert/strict";
import { climbGames } from "../src/engine/climb.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { revealPositions } from "../src/engine/reels.ts";
import { prepareCZ } from "../src/engine/session-cz.ts";
import type { CZPreset } from "../src/engine/session-cz.ts";
import type { Flag, GameState, Party } from "../src/engine/types.ts";
import { storyBeat } from "../src/talk-pool.ts";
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
function play(s: GameState, role: Flag) {
  assert(start(s, role, noWin));
  const spin = s.spin!;
  finish(s);
  return spin;
}
const preset: CZPreset = {
  kind: "cz",
  game: 1,
  result: "auto",
};

await test("ユニゾンのスイカで突破し、途中復元と取りこぼしは払い出しだけに影響", () => {
  const base = session("cz", 3);
  base.run = { part: 3, clear: false, locked: false, drive: false };
  const rolls = [0.9, 0.76, 0.8];
  assert(start(base, "melon", () => rolls.shift() ?? 0.99));
  assert.equal(base.spin!.event, "pass");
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
    assert.equal(s.verdict?.kind, "opening");
    assert.equal(s.games, 1);
    assert.equal(s.meters[1].clearance, 1);
  }
});

await test("途中の外れは次のレバーも静かで、役別の会話も重ねない", () => {
  for (const [kind, role] of [
    ["extra", "bell"],
    ["cz", "replay"],
    ["cz", "miss"],
  ] as const) {
    const s = session(kind);
    const values = [0.99];
    assert(start(s, role, () => values.shift() ?? 0));
    assert.equal(s.spin!.event, "");
    assert.equal(storyBeat(s), undefined);
  }
});

await test("最終Gの外れは次のレバーで告知する", () => {
  const s = session("cz", 1);
  prepareCZ(s, {
    ...preset,
    game: 8,
    result: "miss",
  });
  play(s, "miss");
  assert.equal(s.left, 0);
  assert.equal(s.mode, "cz");
  play(s, "miss");
  assert.equal(s.mode, "normal");
  assert.deepEqual(s.verdict, { won: false, kind: "cz" });

  assert(start(s, "miss", noWin));

  assert.deepEqual(s.spin!.verdict, { won: false, kind: "cz" });
});

await test("上位CZの成功から特化ゾーンに昇格しても当該Gの小役を上書きしない", () => {
  const s = session("extra", 1);
  s.run = { part: 3, clear: false, locked: false, drive: false };
  const rolls = [0.2, 0.99, 0, 0.01];
  assert(start(s, "", () => rolls.shift() ?? 0.9));
  assert.equal(s.spin!.role, "bell");
  assert.equal(s.spin!.event, "legend");
  finish(s);
  assert.equal(s.pay, 1);
  assert.equal(s.mode, "legend");
  assert.equal(s.left, climbGames);
});

await test("旧保存のセッション当選はフリーズ情報を捨て、当落を保持してセッション柄揃いへ進む", () => {
  const s = session("extra");
  s.run = { part: 3, clear: false, locked: false, drive: false };
  assert(start(s, "strong", noWin));
  delete s.spin!.signal;
  const saved = readTransfer(
    malformed(snapshot(Object.assign(s, { czFreeze: null }))),
  ).s;
  assert.deepEqual(saved.spin?.signal, { kind: "extra" });
  finish(saved);
  assert(start(saved, "bell", noWin));
  assert.deepEqual(saved.positions, revealPositions());
});

await test("和楽器は天井と無関係に4パート進み、延長中も保証と上位の行き先を復元する", () => {
  for (const role of ["strong", "middleCherry"] as const) {
    let s = initial();
    prepareCZ(s, { kind: "extra", game: 8, result: "miss" });
    play(s, "miss");
    assert.equal(s.left, 0);
    s.since = 600;
    for (const pay of ["replay", "common"] as const) {
      play(s, pay);
      assert.equal(s.mode, "extra");
      assert.equal(s.left, 0);
    }
    const loss = reload(s);
    play(loss, "miss");
    assert.deepEqual(loss.verdict, { kind: "extra", won: false });
    play(s, role);
    for (let part = 1; part <= 3; part++) {
      s = reload(s);
      assert(s.run?.locked);
      assert.equal(s.verdict, null);
      play(s, "miss");
      assert.equal(s.run?.part, part);
    }
    if (role === "middleCherry") {
      s = reload(s);
      assert.equal(s.parody?.turn, 4);
      assert.equal(s.verdict, null);
      play(s, "miss");
      assert.equal(s.parody?.turn, 5);
    }
    assert.equal(s.verdict?.kind, role === "strong" ? "upper" : "legend");
    s = reload(s);
    assert(start(s, "miss"));
    assert.deepEqual(s.positions, revealPositions());
    assert.equal(s.spin?.stopped.length, 0);
  }
});
