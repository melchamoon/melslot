import { test } from "node:test";
import assert from "node:assert/strict";
import { startDebug, finishDebug } from "../src/debug/draw.ts";
import { debugPreferences } from "../src/debug/preferences.ts";
import { describe } from "../src/debug/draw-plans.ts";
import { onMidway } from "../src/engine/entry.ts";
import { initial, stop } from "../src/engine/game.ts";
import type { Flag, GameState } from "../src/engine/types.ts";

// The cabinet places local presets from inside stop(), as the debug menu does.
function play(s: GameState, flag: Flag, input: Record<string, string>) {
  const { plan, data } = describe(flag, input);
  const prefs = debugPreferences({
    debug: { force: flag, details: plan ? data : undefined },
  });
  onMidway((state) => finishDebug(state, prefs));
  assert(startDebug(s, prefs, () => 0.97));
  for (const i of [0, 1, 2]) if (s.spin) assert(stop(s, i));
  assert.equal(prefs.inFlight, undefined);
}

await test("STの途中から始めると、飛ばした突入映像を図鑑に加えない", () => {
  const s = initial();
  play(s, "at", { phase: "main", left: "30" });
  assert.equal(s.mode, "rush");
  assert.equal(s.lastClip, "");
  assert.deepEqual(s.movies, {});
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
