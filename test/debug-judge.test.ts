import assert from "node:assert/strict";
import test from "node:test";
import { describe } from "../src/debug/draw-plans.ts";
import { finishDebug, startDebug } from "../src/debug/draw.ts";
import { debugPreferences } from "../src/debug/preferences.ts";
import { initial, stop } from "../src/engine/game.ts";
import { decideJudge } from "../src/engine/live-judge.ts";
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
  for (const index of [0, 2, 1]) assert(stop(s, index));
  finishDebug(s, debug);
}
function ready(details: Draft) {
  let s = initial(),
    debug = queued("judge", details);
  for (const step of ["win", "win", "ready"]) {
    spin(s, debug);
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
        outcome: "miss",
      });
      const s = initial();
      spin(s, debug);
      assert.equal(s.hold?.pending, true);
      assert.equal(s.hold?.prize, "");
      assert.equal(s.hold?.right?.floor, rank === "at" ? "bonus" : "double");
      spin(s, debug);
      const copy = restore(s, debug);
      assert.equal(copy.s.verdict?.kind, "judge");
      assert.equal(copy.s.judge?.step, "win");
      assert.equal(copy.s.judge?.kind, undefined);
      assert.equal(copy.debug.judge?.kind, "blue");
    }
});

await test("赤7は種類だけ指定でき、Wは旧予約の枚数指定に関係なく200枚から開始", () => {
  assert.equal(ready({ kind: "bonus" }).s.left, 100);
  for (const target of ["200", "253", "350"]) {
    const legacy = { kind: "double", fixed: "fixed", target };
    const { s, debug } = ready(legacy);
    assert.deepEqual(debug.judge, { kind: "double" });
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
    const direct = queued("double", { fixed: "fixed", left: target });
    assert(!direct.details?.fixed && !direct.details?.left);
    const t = initial();
    spin(t, direct);
    assert.equal(t.left, 200);
    assert.equal(t.attack, null);
  }
});

await test("青7の各停止を独立指定し、300枚をまたぐゲームと終了・継続を区別", () => {
  for (const outcome of [
    "auto",
    "cross",
    "miss",
    "bell",
    "common",
    "replay",
    "cherry",
  ]) {
    const { s, debug } = ready({
      kind: "blue",
      outcome,
      lever: "5",
      first: "10",
      second: "25",
      third: "50",
    });
    assert(startDebug(s, debug, () => 0.98));
    const base = outcome === "auto" ? 0 : outcome === "cross" ? 295 : 300;
    const done = outcome === "miss" || outcome === "bell";
    assert.equal(s.amount?.value, base + 5);
    assert.equal(debug.judge, undefined);
    assert(stop(s, 2));
    const copy = restore(s, debug);
    assert.equal(copy.s.amount?.value, base + 15);
    assert(!stop(copy.s, 2));
    assert(stop(copy.s, 1));
    assert.equal(copy.s.amount?.value, base + 40);
    assert(stop(copy.s, 0));
    const settled = restore(copy.s, copy.debug);
    assert.equal(!!settled.s.amountResult, done);
    assert.equal(
      (settled.s.amountResult ?? settled.s.amount)?.value,
      base + 90,
    );
  }
});

await test("対象外の予約は捨てず、壊れた種類・加算・枚数は復元しない", () => {
  for (const data of [
    { kind: "blue", outcome: "miss", lever: "55" },
    { kind: "invalid" },
  ]) {
    const judge = { ...describe("judge", data).data, ...data };
    assert.equal(debugPreferences({ debug: { judge } }).judge, undefined);
  }
  const s = initial();
  const prefs = queued("judge", { kind: "blue", outcome: "cherry" });
  spin(s, prefs);
  const queuedCZ = queued("cz", { game: "3" });
  Object.assign(prefs, queuedCZ);
  spin(s, prefs);
  spin(s, prefs);
  assert.equal(prefs.force, "cz");
  assert.deepEqual(prefs.details, queuedCZ.details);
  assert.equal(s.judge?.step, "ready");
});
