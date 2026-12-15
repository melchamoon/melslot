import assert from "node:assert/strict";
import test from "node:test";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import { decideJudge } from "../src/engine/live-judge.ts";
import type { GameState, JudgeKind } from "../src/engine/types.ts";
import { judgeFrame } from "../src/judge-frame.ts";

const view = (s: GameState) => judgeFrame(s, false, false);
const rng = () => 0.94;
const titles = {
  bonus: "BIG BONUS",
  double: "W BONUS",
  blue: "SKY BONUS",
};
function startJudge() {
  const s = initial();
  assert(start(s, "judge", rng));
  for (const i of [0, 1, 2]) assert(stop(s, i));
  assert.equal(view(s), undefined);
  assert(start(s, "miss", rng));
  assert.equal(s.bonusNotice?.kind, "judge");
  for (const i of [0, 1, 2]) {
    assert.equal(view(s), undefined);
    assert(stop(s, i));
  }
  assert.equal(view(s), undefined);
  assert(start(s, "miss", rng));
  for (const [index, i] of [2, 0, 1].entries()) {
    const frame = view(s);
    assert.equal(frame?.title, "LIVE JUDGE");
    assert.equal(frame?.stops, index);
    assert.equal(frame?.cue, "");
    assert.equal(frame?.kind, undefined);
    assert.equal(frame?.value, undefined);
    assert(stop(s, i));
  }
  assert.equal(view(s)?.step, "ready");
  assert.equal(view(s)?.cue, "");
  assert.equal(s.judge?.kind, undefined);
  return s;
}

function selected(kind: JudgeKind) {
  const s = startJudge();
  const before = [s.games, s.coins];
  assert(decideJudge(s, rng, kind));
  assert.deepEqual([s.games, s.coins], before);
  assert.equal(judgeFrame(s, true, false)?.kind, undefined);
  assert.equal(judgeFrame(s, true, false)?.cue, "");
  const shown = judgeFrame(s, true, true);
  assert.equal(shown?.title, titles[kind]);
  assert.equal(shown?.kind, kind);
  assert.deepEqual(view(s), shown);
  return s;
}

await test("ST当選の確定画とLIVE JUDGEは種類を伏せ、着地だけで初めて示す", () => {
  const red = selected("bonus");
  assert.equal(view(red)?.cue, "");
  assert(start(red, "miss", rng));
  assert.equal(view(red), undefined);
  const frames = (["bonus", "double", "blue"] as const).map((kind) =>
    judgeFrame(selected(kind), true, false),
  );
  assert.deepEqual(frames[0], frames[1]);
  assert.deepEqual(frames[1], frames[2]);
});

await test("Wは着地で枚数を出さず、次のレバーでは通常のボーナスへ進む", () => {
  const s = selected("double");
  assert.equal(view(s)?.cue, "");
  assert.equal(view(s)?.step, "seven");
  assert(start(s, "bell", rng));
  assert.equal(view(s), undefined);
  assert(s.spin?.nav);
  assert.equal(s.left, 200);
});

await test("青7の上乗せは第3停止で表示し、終了後はMAX BETで合計だけを表示する", () => {
  const s = selected("blue");
  for (let game = 0; game < 7; game++) {
    assert(start(s, "miss", rng));
    for (const i of [2, 1, 0]) {
      const frame = view(s);
      assert(frame);
      assert.equal(frame.value, game * 50);
      assert.deepEqual(frame.hits, []);
      assert.equal(frame.cue, "");
      assert(stop(s, i));
    }
    if (game < 6) assert.deepEqual(view(s)?.hits, [50]);
  }
  assert.equal(view(s)?.step, "amount");
  assert(maxBet(s));
  assert.equal(view(s)?.step, "result");
  assert.equal(view(s)?.cue, "");
  assert.equal(view(s)?.value, 300);
  assert.equal(view(s)?.last, 0);
  assert(start(s, "miss", rng));
  assert.equal(view(s), undefined);
});
