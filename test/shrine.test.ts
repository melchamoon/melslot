import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import { decideJudge, openJudge } from "../src/engine/live-judge.ts";
import { inPractice } from "../src/engine/practice.ts";
import { sevenPositions } from "../src/engine/reels.ts";
import { offerShrine } from "../src/engine/shrine.ts";
import type { GameState } from "../src/engine/types.ts";
import { restoreGameState } from "../src/save-state.ts";
import { playGame } from "./support.ts";

function ordinary(since = 100): GameState {
  return { ...initial(), since, games: since };
}
const reload = (s: GameState) => restoreGameState(structuredClone(s));
function blessed(since = 100) {
  const s = ordinary(since);
  assert(offerShrine(s));
  s.shrine!.step = "blessed";
  return reload(s);
}

await test("未当選で100Gを終えた日常だけが対象。参拝の途中は賭けられない", () => {
  assert(!offerShrine(ordinary(99)));
  for (const patch of [
    { at: 1 },
    { hits: 1 },
    { liveEnded: true },
    { mode: "cz" },
    { mode: "extra" },
    { boost: 10, boostView: "stage" },
    { pledge: { award: "at", left: 1, omen: "phone" } },
    { cue: { track: "drum", left: 1, prize: "" } },
    { verdict: { kind: "cz", won: false } },
  ] as const)
    assert(!offerShrine({ ...ordinary(), ...patch }));
  let s = ordinary(99);
  assert(start(s, "miss"));
  assert(!offerShrine(s));
  for (const i of [0, 1, 2]) assert(stop(s, i));
  assert(offerShrine(s));
  for (const step of ["prayer", "gift"] as const) {
    s.shrine!.step = step;
    s = reload(s);
    assert.equal(s.shrine?.step, step);
    assert(!offerShrine(s));
    assert(!start(s));
    assert(!maxBet(s));
  }
  assert.throws(() => reload({ ...s, hits: 1 }));
  assert.throws(() =>
    reload({ ...s, shrine: { step: "blessed", since: 101 } }),
  );
  assert.throws(() =>
    reload({ ...s, shrine: { step: "blessed", since: 100, rescuing: true } }),
  );
});

await test("公園・練習を経て残り0Gから4パートを順に突破。各停止途中と確定後を復元しても赤7シングル", () => {
  for (const since of [100, 139]) {
    let s = blessed(since);
    let practice = false,
      song = false;
    const parts: number[] = [];
    for (let i = 0; i < 80 && !s.at; i++) {
      assert(start(s, "", () => 0.98));
      if (!i) assert.equal(s.spin?.park?.gate, 101);
      if (s.cue && inPractice(s.cue)) practice = true;
      if (s.cue && !inPractice(s.cue)) song = true;
      if (s.mode === "cz" && !s.left) {
        assert(s.run?.clear);
        parts.push(s.run.part);
        const final = s.run.part === 3;
        assert.equal(s.spin?.event, final ? "judge" : "");
        assert.equal(s.spin?.signal?.kind, final ? "cz" : undefined);
      }
      assert(stop(s, 0));
      s = reload(s);
      for (const j of [1, 2]) assert(stop(s, j));
      s = reload(s);
      assert(!offerShrine(s));
    }
    assert(practice && song);
    assert.deepEqual(parts, [0, 1, 2, 3]);
    assert.equal(s.at, 1);
    assert.equal(s.hits, 1);
    assert(!s.shrine);
    assert.equal(s.judge?.redOnly, true);
    assert.equal(s.verdict?.kind, "judge");
    assert(start(s, "", () => 0.98));
    s = reload(s);
    for (const j of [0, 1, 2]) assert(stop(s, j));
    s = reload(s);
    assert(openJudge(s));
    s = reload(s);
    assert(decideJudge(s, () => 0));
    s = reload(s);
    assert.equal(s.bonusType, "bonus");
    assert.equal(s.left, 100);
    assert.deepEqual(s.positions, sevenPositions("bonus"));
    assert.equal(s.meters[s.setting]?.red, 1);
    assert(!offerShrine({ ...ordinary(100), at: s.at, hits: s.hits }));
  }
});

await test("通常・超で終了するはずの押し順ベルから連続突破し、最終パートがリプレイでも救済当選を復元する", () => {
  for (const high of [false, true]) {
    let s: GameState = { ...blessed(), mode: "cz", left: 0, high };
    playGame(s, "bell", 0.99);
    assert.equal(s.run?.part, 0);
    for (const [role, part] of [
      ["common", 1],
      ["miss", 2],
    ] as const) {
      s = reload(s);
      assert.equal(s.mode, "cz");
      assert.equal(s.left, 0);
      assert(!s.verdict && !s.judge && !s.at);
      playGame(s, role, 0.99);
      assert.equal(s.run?.part, part);
      assert(s.run.clear);
    }
    assert(start(s, "", () => 0.1));
    assert.equal(s.spin?.role, "replay");
    assert.equal(s.run?.part, 3);
    assert(stop(s, 0));
    s = reload(s);
    for (const i of [1, 2]) assert(stop(s, i));
    s = reload(s);
    assert(s.judge?.redOnly);
    assert(s.verdict?.won);
    assert.equal(s.verdict.session?.kind, high ? "high" : "cz");
    assert(!s.shrine);
  }
});

await test("残り1Gと延長中に自力で突破したパートの続きから救済する", () => {
  const s: GameState = { ...blessed(), mode: "cz", left: 1 };
  playGame(s, "miss", 0.01);
  assert.equal(s.left, 0);
  playGame(s, "replay", 0.01);
  assert.equal(s.run?.part, 1);
  assert(s.run?.clear && !s.shrine?.rescuing);
  playGame(s, "miss", 0.99);
  assert.equal(s.run?.part, 2);
  assert(s.shrine?.rescuing && !s.verdict);
  playGame(s, "miss", 0.99);
  assert.equal(s.run?.part, 3);
  assert(s.judge?.redOnly);
});

await test("加護があっても残り1Gは通常抽選。0Gで自力の突破保証を得たときは通常の当選先へ進む", () => {
  const s: GameState = { ...blessed(), mode: "cz", left: 1 };
  playGame(s, "miss", 0.99);
  assert.equal(s.left, 0);
  assert.equal(s.run?.clear, false);
  playGame(s, "strong", 0.99);
  assert(s.run?.locked);
  for (const part of [1, 2, 3]) {
    playGame(s, "miss", 0.99);
    assert.equal(s.run?.part, part);
  }
  assert.equal(s.bonusType, "opening");
  assert(!s.judge && !s.shrine);
});

await test("延長中の自力成功と直撃の当選先は変えず、加護を消費する", () => {
  for (const high of [true, false]) {
    const s: GameState = {
      ...blessed(),
      mode: "cz",
      left: 0,
      high,
      run: { part: 3, clear: false, locked: false, drive: false },
    };
    playGame(s, "common", 0.99);
    assert.equal(s.mode, "cz");
    assert(s.shrine);
    playGame(s, "replay", 0.01);
    assert.equal(s.bonusType, "opening");
    assert(!s.shrine);
    assert.equal(s.at, 1);
    assert.equal(s.hits, 0);
    assert(!offerShrine({ ...ordinary(), at: s.at }));
  }
  const s = blessed();
  playGame(s, "middleCherry", 0.99);
  for (let i = 0; s.pledge && i < 10; i++) playGame(s, "miss", 0.99);
  assert(!s.shrine);
  assert(s.judge && !s.judge.redOnly);
  playGame(s, "miss", 0.99);
  assert(openJudge(s));
  assert(decideJudge(s, () => 0));
  assert.equal(s.bonusType, "blue");
});

await test("参拝直後に押し順ペナルティが残っていても、公園の開始を遅らせず次のゲームに繰り越す", () => {
  const s = blessed();
  s.penalty = 1;
  playGame(s, "", 0.98);
  assert.equal(s.park?.gate, 101);
  assert.equal(s.since, 101);
  assert.equal(s.penalty, 1);
  playGame(s, "", 0.98);
  assert.equal(s.since, 101);
  assert(!s.penalty);
  assert.equal(reload(s).park?.left, 31);
});

await test("機械割の測定では100Gを超えても神社のチュートリアルを適用しない", () => {
  // 設定0は天井前に自力当選しない。参拝を含めるとこの区間内に当選する。
  const output = execFileSync(
    process.execPath,
    ["tools/simulate.ts", "200", "0", "131071"],
    { encoding: "utf8" },
  );
  const result = JSON.parse(output);
  assert.equal(result.at, null);
  assert.equal(result.normal, 200);
});
