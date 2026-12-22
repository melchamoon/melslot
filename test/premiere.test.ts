import assert from "node:assert/strict";
import test from "node:test";
import { startDebug, stopDebug } from "../src/debug/draw.ts";
import { describe } from "../src/debug/draw-plans.ts";
import { debugPreferences } from "../src/debug/preferences.ts";
import { initial, maxBet } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import {
  drawPremiere,
  isPremiere,
  premiereIds,
  premiereRate,
} from "../src/premiere.ts";
import { restoreGameState } from "../src/save-state.ts";
import { fixTalkDraw } from "./support.ts";

const reload = (s: GameState) => restoreGameState(structuredClone(s));
// The lever that announces an ordinary live bonus.
function announce(details: Record<string, string>) {
  const s = initial();
  const debug = debugPreferences({
    debug: { force: "judge", details: describe("judge", details).data },
  });
  assert(startDebug(s, debug, () => 0.98));
  assert.equal(s.premiere, undefined);
  for (const reel of s.spin?.nav ?? [0, 1, 2])
    assert(stopDebug(s, debug, reel));
  delete s.scene;
  if (!s.replay) assert(maxBet(s));
  assert(startDebug(s, debug, () => 0.98));
  return { s, debug };
}

await test("プレミアは当選を告知したレバーで一度だけ選び、停止と再読込では選び直さない", (t) => {
  t.after(fixTalkDraw(0).restore);
  for (const kind of ["bonus", "double", "blue"]) {
    const { s, debug } = announce({ kind });
    assert.equal(s.bonusNotice?.kind, "judge");
    assert.equal(s.premiere, premiereIds[0], kind);
    for (const reel of s.spin?.nav ?? [0, 1, 2]) {
      assert.equal(reload(s).premiere, s.premiere);
      assert(stopDebug(s, debug, reel));
    }
    delete s.scene;
    if (!s.replay) assert(maxBet(s));
    assert(startDebug(s, debug, () => 0.98));
    assert.equal(s.premiere, undefined);
  }
});

await test("告知のない回転と、別の入り方を持つ告知では選ばない", () => {
  const s = initial();
  drawPremiere(s, () => 0);
  assert.equal(s.premiere, undefined);
  for (const kind of ["drive", "legend", "opening"]) {
    const other = Object.assign(initial(), {
      bonusNotice: { kind },
      premiere: "studio",
    });
    drawPremiere(other, () => 0);
    assert.equal(other.premiere, undefined, kind);
  }
});

await test("3種は同じ率から等しく選ぶ", () => {
  const { s } = announce({ kind: "bonus", premiere: "none" });
  assert.equal(s.premiere, undefined);
  for (const [i, id] of premiereIds.entries()) {
    const rolls = [0, (i + 0.5) / premiereIds.length];
    drawPremiere(s, () => rolls.shift()!);
    assert.equal(s.premiere, id);
  }
  drawPremiere(s, () => premiereRate);
  assert.equal(s.premiere, undefined);
});

await test("デバッグは3種と通常を指定でき、未知の値は絵だけを外す", (t) => {
  t.after(fixTalkDraw(0.999).restore);
  for (const premiere of premiereIds) {
    const { s } = announce({ kind: "bonus", premiere });
    assert.equal(s.premiere, premiere);
    const old = reload(Object.assign(structuredClone(s), { premiere: "gone" }));
    assert.equal(old.premiere, undefined);
    assert.deepEqual(old.bonusNotice, s.bonusNotice);
    assert.equal(old.coins, s.coins);
  }
  assert(!isPremiere("toString"));
  const away = Object.assign(initial(), { premiere: "dream" });
  assert.equal(reload(away).premiere, undefined);
});
