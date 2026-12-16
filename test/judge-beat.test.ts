import assert from "node:assert/strict";
import test from "node:test";
import { initial, start, stop } from "../src/engine/game.ts";
import { decideJudge } from "../src/engine/live-judge.ts";
import type { GameState } from "../src/engine/types.ts";
import { judgeBeat, judgeLamp } from "../src/judge-beat.ts";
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

await test("全6通りで停止順に照明が移り、第1停止はめるちゃも、第2停止はナギ、第3停止で二人へ", () => {
  for (const first of [0, 1, 2]) {
    for (const second of [0, 1, 2]) {
      if (second === first) continue;
      const order = [first, second, 3 - first - second];
      const s = prepared();
      const cuts = [
        { cut: "count", countdown: 2 },
        { cut: "pick", countdown: 1 },
        { cut: "unison" },
      ];
      assert.deepEqual(judgeBeat(view(s)), { cut: "duet", countdown: 3 });
      assert.deepEqual(judgeBeat(view(restore(s))), {
        cut: "duet",
        countdown: 3,
      });
      for (const [step, reel] of order.entries()) {
        const previous = order.slice(0, step);
        assert(stop(s, reel));
        const visible = s.spin?.stopped ?? [];
        const frame = view(s);
        assert.equal(frame?.kind, undefined);
        assert.equal(judgeLamp(frame, visible, previous), positions[reel]);
        const beat = judgeBeat(frame);
        assert.deepEqual(beat, cuts[step]);
        const loaded = restore(s);
        const resumed = loaded.spin?.stopped ?? [];
        assert.deepEqual(judgeBeat(view(loaded)), beat);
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
    assert.deepEqual(judgeBeat(unknown), {
      cut: "focus",
      badge: "運命の一音",
    });
    assert.equal(unknown?.gain, undefined);
    const landed = judgeFrame(s, true, true);
    assert.equal(landed?.kind, kind);
    assert.equal(judgeBeat(landed), undefined);
    assert.equal(landed?.gain, undefined);
  }
});
