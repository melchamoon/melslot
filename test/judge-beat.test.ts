import assert from "node:assert/strict";
import test from "node:test";
import { initial, start, stop } from "../src/engine/game.ts";
import { decideJudge, openJudge } from "../src/engine/live-judge.ts";
import type { GameState } from "../src/engine/types.ts";
import { judgeBeat } from "../src/judge-beat.ts";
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

await test("レバー待ちは表紙で、着地までは3種類とも二人への寄り。上位当選・青7の先出しなし", () => {
  for (const kind of ["bonus", "double", "blue"] as const) {
    const s = initial();
    for (const force of ["judge", "miss"] as const) {
      assert(start(s, force, rng));
      for (const reel of [2, 1, 0]) assert(stop(s, reel));
    }
    assert.equal(view(s), undefined);
    assert(openJudge(s));
    for (const t of [s, restore(s)]) {
      assert.deepEqual(judgeBeat(view(t)), { cut: "call" });
      assert.equal(view(t)?.kind, undefined);
    }
    assert(decideJudge(s, rng, kind));
    const unknown = judgeFrame(s, true, false);
    assert.deepEqual(judgeBeat(unknown), {
      cut: "focus",
      badge: "運命の一音",
    });
    assert.equal(unknown?.kind, undefined);
    const landed = judgeFrame(s, true, true);
    assert.equal(landed?.kind, kind);
    assert.equal(judgeBeat(landed), undefined);
  }
});
