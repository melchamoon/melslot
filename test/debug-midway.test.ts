import { test } from "node:test";
import assert from "node:assert/strict";
import { startDebug, stopDebug } from "../src/debug/draw.ts";
import { debugPreferences } from "../src/debug/preferences.ts";
import { describe } from "../src/debug/draw-plans.ts";
import { initial } from "../src/engine/game.ts";
import type { Flag, GameState } from "../src/engine/types.ts";

function queue(flag: Flag, input: Record<string, string>) {
  const { plan, data } = describe(flag, input);
  return debugPreferences({
    debug: { force: flag, details: plan ? data : undefined },
  });
}
function play(s: GameState, flag: Flag, input: Record<string, string>) {
  const prefs = queue(flag, input);
  assert(startDebug(s, prefs, () => 0.97));
  for (const i of [0, 1, 2]) if (s.spin) assert(stopDebug(s, prefs, i));
  assert.equal(prefs.inFlight, undefined);
}

await test("STの途中から始めると、突入映像を飛ばす", () => {
  const s = initial();
  play(s, "at", { phase: "main", left: "30" });
  assert.equal(s.mode, "rush");
  assert.equal(s.lastClip, "");
});

await test("ストーリーで上位STの途中から始めると、上位ライブ突入を1回数える", () => {
  const s = initial();
  play(s, "hold", { rank: "top", phase: "main", left: "30", hold: "judge" });
  assert(s.upper);
  assert.equal(s.top, 1);
});

await test("ST中にセッションを予約すると、確定した停止でセッション突入を数える", () => {
  const s = initial();
  play(s, "at", { phase: "main", left: "30" });
  assert(s.live);
  play(s, "cz", { result: "miss", game: "1", freeze: "none" });
  assert.equal(s.mode, "cz");
  assert.equal(s.cz, 1);
  assert.equal(s.meters[s.setting]?.cz, 1);
  assert(!s.upper);
});

await test("別々の遊技を交互に停止しても第3停止でそれぞれの予約だけを消化する", () => {
  const first = initial();
  const second = initial();
  const firstPrefs = queue("at", { phase: "main", left: "30" });
  const secondPrefs = queue("at", { phase: "st", left: "7" });
  assert(startDebug(first, firstPrefs, () => 0.97));
  assert(startDebug(second, secondPrefs, () => 0.97));
  for (const index of [0, 1]) {
    assert(stopDebug(first, firstPrefs, index));
    assert(stopDebug(second, secondPrefs, index));
  }
  assert(firstPrefs.inFlight);
  assert(secondPrefs.inFlight);
  assert(stopDebug(first, firstPrefs, 2));
  assert.equal(firstPrefs.inFlight, undefined);
  assert(secondPrefs.inFlight);
  assert(stopDebug(second, secondPrefs, 2));
  assert.equal(secondPrefs.inFlight, undefined);
  assert.equal(first.phase, "main");
  assert.equal(first.left, 30);
  assert.equal(second.phase, "st");
  assert.equal(second.left, 7);
});
