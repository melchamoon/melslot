import assert from "node:assert/strict";
import test from "node:test";
import { pushAmount } from "../src/engine/bonus-amount.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { decideJudge } from "../src/engine/live-judge.ts";
import type { GameState, JudgeKind } from "../src/engine/types.ts";
import { judgeFrame } from "../src/judge-frame.ts";

const view = (s: GameState) => judgeFrame(s, false, false);
const rng = () => 0.94;
const titles = { bonus: "BIG BONUS", double: "W BONUS", blue: "BLUE BONUS" };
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
    assert.equal(frame?.kind, undefined);
    assert.equal(frame?.value, undefined);
    assert(stop(s, i));
  }
  assert.equal(view(s)?.step, "ready");
  assert.equal(s.judge?.kind, undefined);
  return s;
}

function selected(kind: JudgeKind) {
  const s = startJudge();
  const before = [s.games, s.coins];
  assert(decideJudge(s, rng, kind));
  assert.deepEqual([s.games, s.coins], before);
  assert.equal(judgeFrame(s, true, false)?.kind, undefined);
  const shown = judgeFrame(s, true, true);
  assert.equal(shown?.title, titles[kind]);
  assert.equal(shown?.kind, kind);
  assert.deepEqual(view(s), shown);
  return s;
}

await test("ST当選の確定画とLIVE JUDGEは種類を伏せ、着地だけで初めて示す", () => {
  const red = selected("bonus");
  assert.match(view(red)?.cue ?? "", /100枚/);
  assert(start(red, "miss", rng));
  assert.equal(view(red), undefined);
  const frames = (["bonus", "double", "blue"] as const).map((kind) =>
    judgeFrame(selected(kind), true, false),
  );
  assert.deepEqual(frames[0], frames[1]);
  assert.deepEqual(frames[1], frames[2]);
});

await test("連打中の表示はWの停止目標を含めず、表示を読み直しても進まない", () => {
  const s = selected("double");
  assert(start(s, "miss", rng));
  assert.equal(view(s)?.value, 0);
  assert.equal(pushAmount(s), 10);
  const pending = view(s);
  assert.equal(pending?.value, 10);
  assert(s.amount?.kind === "double");
  const { target } = s.amount;
  assert.deepEqual(view(s), pending);
  assert(!JSON.stringify(pending).includes(String(target)));
  while (s.amount) assert(pushAmount(s));
  assert.equal(view(s)?.step, "result");
  assert.equal(view(s)?.value, target);
});

await test("青7はレバーと各停止済みの分だけ表示し、最終停止の加算も結果に残す", () => {
  const s = selected("blue");
  for (const game of [0, 1, 2]) {
    assert(start(s, "miss", rng));
    for (const [n, i] of [2, 1, 0].entries()) {
      const frame = view(s);
      assert(frame);
      assert.equal(frame.value, game * 200 + (n + 1) * 50);
      assert.deepEqual(frame.hits, Array(n + 1).fill(50));
      assert(!Object.hasOwn(frame, "done"));
      assert.equal(frame.cue.includes("小役で継続"), game === 2);
      assert(stop(s, i));
    }
    if (game < 2) assert.deepEqual(view(s)?.hits, [50, 50, 50, 50]);
  }
  assert.equal(view(s)?.step, "result");
  assert.equal(view(s)?.value, 600);
  assert.equal(view(s)?.last, 50);
  assert(start(s, "miss", rng));
  assert.equal(view(s), undefined);
});
