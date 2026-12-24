import assert from "node:assert/strict";
import test from "node:test";
import { describe } from "../src/debug/draw-plans.ts";
import { startDebug, stopDebug } from "../src/debug/draw.ts";
import { debugPreferences } from "../src/debug/preferences.ts";
import { initial } from "../src/engine/game.ts";
import { decideJudge, openJudge } from "../src/engine/live-judge.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import type { Draft } from "../src/debug/draw-fields.ts";
import type { DebugPreferences } from "../src/debug/preferences.ts";

function queued(force: Flag, data: Draft) {
  return debugPreferences({
    debug: { force, details: describe(force, data).data },
  });
}
function restore(s: GameState, debug: DebugPreferences) {
  const copy = readTransfer(
    writeTransfer({ s, debug, sound: false, levels: {} }),
  );
  assert(copy.debug);
  return { s: copy.s, debug: copy.debug };
}
function spin(s: GameState, debug: DebugPreferences) {
  assert(startDebug(s, debug, () => 0.98));
  for (const index of [0, 2, 1]) assert(stopDebug(s, debug, index));
}
function ready(details: Draft) {
  let s = initial(),
    debug = queued("judge", details);
  for (const step of ["win", "win", "ready"]) {
    if (step === "ready") assert(openJudge(s));
    else spin(s, debug);
    ({ s, debug } = restore(s, debug));
    assert.equal(s.judge?.step, step);
    assert.equal(s.judge?.kind, undefined);
    assert.equal(s.bonusType, "");
    assert.deepEqual(debug.judge, describe("judge", details).data);
  }
  const kind = debug.judge?.kind;
  assert(kind === "bonus" || kind === "double" || kind === "blue");
  assert(decideJudge(s, () => 0.98, kind));
  assert.equal(s.judge?.kind, details.kind);
  assert(!decideJudge(s, () => 0.1, "blue"));
  return restore(s, debug);
}

await test("STストーリーは初回・前半・アンコールで7の種類を伏せてLIVE JUDGEへ", () => {
  for (const rank of ["at", "top"])
    for (const phase of ["intro", "main", "st"]) {
      if (phase === "intro" && rank === "top") continue;
      const debug = queued("hold", {
        rank,
        phase,
        holdTotal: "2",
        holdLeft: "1",
        kind: "blue",
      });
      const s = initial();
      spin(s, debug);
      assert(s.hold);
      assert.equal(s.hold?.right?.floor, rank === "at" ? "bonus" : "double");
      spin(s, debug);
      const copy = restore(s, debug);
      assert.equal(copy.s.verdict?.kind, "judge");
      assert.equal(copy.s.judge?.step, "win");
      assert.equal(copy.s.judge?.kind, undefined);
      assert.equal(copy.debug.judge?.kind, "blue");
    }
});

await test("赤7は種類だけ指定でき、Wは200枚から開始", () => {
  assert.equal(ready({ kind: "bonus" }).s.left, 100);
  {
    const { s, debug } = ready({ kind: "double" });
    assert.deepEqual(debug.judge, { kind: "double", premiere: "auto" });
    assert.equal(s.left, 200);
    debug.force = "legend";
    assert(startDebug(s, debug));
    assert.equal(debug.judge, undefined);
    assert.equal(debug.force, "legend");
    const copy = restore(s, debug);
    assert(copy.s.spin);
    assert.equal(copy.s.amount, null);
    assert.equal(copy.s.left, 200);
    assert.equal(copy.debug.force, "legend");
  }
});

await test("青7の次のレバーから上乗せが始まり、保存しても同じ玉のまま", () => {
  const { s, debug } = ready({ kind: "blue" });
  assert(startDebug(s, debug, () => 0.98));
  assert.equal(s.amount?.value, 0);
  assert.equal(s.amount.turn?.load?.length, 3);
  assert.equal(debug.judge, undefined);
  const copy = restore(s, debug);
  assert.deepEqual(copy.s.amount, s.amount);
});

await test("対象外の予約は捨てず、壊れた種類・開始条件は復元しない", () => {
  const broken = { ...describe("judge").data, kind: "invalid" };
  assert.equal(debugPreferences({ debug: { judge: broken } }).judge, undefined);
  const s = initial();
  const prefs = queued("judge", { kind: "blue" });
  spin(s, prefs);
  const queuedCZ = queued("cz", { game: "3" });
  Object.assign(prefs, queuedCZ);
  spin(s, prefs);
  assert(openJudge(s));
  assert.equal(prefs.force, "cz");
  assert.deepEqual(prefs.details, queuedCZ.details);
  assert.equal(s.judge?.step, "ready");
});
