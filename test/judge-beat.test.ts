import assert from "node:assert/strict";
import test from "node:test";
import { initial, start, stop } from "../src/engine/game.ts";
import { decideJudge } from "../src/engine/live-judge.ts";
import type { GameState } from "../src/engine/types.ts";
import { blueBeat, judgeBeat, judgeLamp } from "../src/judge-beat.ts";
import { judgeFrame } from "../src/judge-frame.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { snapshot } from "./support.ts";

function restore(s: GameState) {
  return readTransfer(writeTransfer(snapshot(s))).s;
}
function view(s: GameState) {
  return judgeFrame(s, false, false);
}
const rng = () => 0.94;
const positions = ["left", "center", "right"];

function prepared() {
  const s = initial();
  for (const force of ["judge", "miss"] as const) {
    assert(start(s, force, rng));
    for (const reel of [2, 1, 0]) assert(stop(s, reel));
  }
  assert.equal(view(s), undefined);
  assert(start(s, "miss", rng));
  return s;
}

await test("全6通りで停止順に照明が移り、客席から二人のアップを経て合奏へ進む", () => {
  for (const first of [0, 1, 2]) {
    for (const second of [0, 1, 2]) {
      if (second === first) continue;
      const order = [first, second, 3 - first - second];
      const s = prepared();
      const cuts = first === 2 ? ["pick", "count"] : ["count", "pick"];
      assert.deepEqual(judgeBeat(view(s), []), { cut: "duet" });
      assert.deepEqual(judgeBeat(view(restore(s)), []), { cut: "duet" });
      for (const [step, reel] of order.entries()) {
        const previous = order.slice(0, step);
        assert(stop(s, reel));
        const visible = s.spin?.stopped ?? [];
        const frame = view(s);
        assert.equal(frame?.kind, undefined);
        assert.equal(judgeLamp(frame, visible, previous), positions[reel]);
        const beat = judgeBeat(frame, visible);
        assert.equal(beat?.cut, cuts[step] ?? "unison");
        assert.equal(beat?.badge, ["ONE", "TWO", "THREE!"][step]);
        const loaded = restore(s);
        const resumed = loaded.spin?.stopped ?? [];
        assert.deepEqual(judgeBeat(view(loaded), resumed), beat);
        if (step === 2)
          assert.equal(judgeLamp(view(loaded), resumed, []), undefined);
        assert.equal(stop(s, reel), false);
        assert.deepEqual(view(s), frame);
      }
    }
  }
});

await test("3種類とも着地までは同じカメラ。上位当選・青7の先出しなし", () => {
  for (const kind of ["bonus", "double", "blue"] as const) {
    const s = prepared();
    for (const reel of [0, 1, 2]) assert(stop(s, reel));
    assert(decideJudge(s, rng, kind));
    const unknown = judgeFrame(s, true, false);
    assert.deepEqual(judgeBeat(unknown, []), {
      cut: "focus",
      badge: "運命の一音",
    });
    assert.equal(blueBeat(unknown), undefined);
    const landed = judgeFrame(s, true, true);
    assert.equal(landed?.kind, kind);
    assert.equal(judgeBeat(landed, []), undefined);
    assert.equal(blueBeat(landed), undefined);
  }
});

await test("青7の加算は公開分だけ。最終Gの4発目、再読込、連打、払い出しをまたいで混ざらない", () => {
  const s = prepared();
  for (const reel of [1, 2, 0]) assert(stop(s, reel));
  assert(decideJudge(s, rng, "blue"));
  const hits = [5, 20, 25, 50] as const;
  for (let turn = 0; turn < 4; turn++) {
    assert(start(s, "bell", rng));
    const order = s.spin?.nav;
    assert(order && s.amount);
    s.amount.hits = [...hits];
    s.amount.value = turn * 100 + hits[0];
    for (const [index, n] of hits.entries()) {
      if (index) assert(stop(s, order[index - 1]));
      const frame = view(s);
      assert.equal(frame?.value, turn * 100 + [5, 25, 50, 100][index]);
      assert.deepEqual(blueBeat(frame), {
        amount: n,
        count: index + 1,
        accent: ["light", "light", "bright", "gold"][index],
      });
      assert.deepEqual(blueBeat(view(restore(s))), blueBeat(frame));
      assert.equal(
        judgeLamp(
          frame,
          s.spin?.stopped ?? [],
          order.slice(0, Math.max(0, index - 1)),
        ),
        index === 0 ? undefined : positions[order[index - 1]],
      );
      if (index) {
        assert.equal(stop(s, order[index - 1]), false);
        assert.deepEqual(view(s), frame);
      }
    }
  }
  assert.equal(view(s)?.step, "result");
  assert.equal(s.left, 400);
  assert(start(s, "miss", rng));
  assert.equal(blueBeat(view(s)), undefined);
  assert.equal(judgeBeat(view(s), []), undefined);
});
