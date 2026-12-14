import assert from "node:assert/strict";
import { initial, start, stop } from "../src/engine/game.ts";

// Recreate a save from before LIVE JUDGE. In that format the winning
// story already carried a blue award, including a seven-note attack.
// The supplied values drive the ordinary lottery without a debug flag.
export function beforeBlue(upper: boolean) {
  const s = initial();
  function round(value: number, rolls: number[] = []) {
    assert(start(s, "", () => rolls.shift() ?? value));
    const spin = s.spin!;
    for (const i of spin.nav ?? [0, 1, 2]) assert(stop(s, i));
    return spin;
  }
  const first = round(0.5, [0, upper ? 0.1 : 0.9]);
  assert.equal(first.role, "middleCherry");
  assert.equal(first.event, upper ? "legend" : "at");
  // Bells pay down the prologue, or the seven DUAL DRIVE notes and their bonus.
  for (let step = 0; s.mode !== "rush" && step < 50; step++) round(0.3);
  assert.equal(s.mode, "rush");
  assert.equal(s.upper, upper);
  assert.equal(round(0.001).role, "strong");
  assert(s.hold?.right);
  const { part, story, guaranteed } = s.hold;
  // The old V lasted only two turns. Restore its marker on the already
  // drawn last roll; a newly started V would now run for six turns.
  s.hold = { part, left: 2, total: 2, story, prize: "blue" };
  assert.equal(round(0.98).role, "miss");
  assert.equal(s.hold?.left, 1);
  assert(start(s, "", () => 0.2));
  assert.equal(s.spin!.role, "bell");
  assert.equal(s.spin!.event, "blue");
  s.hold.guaranteed = guaranteed;
  assert.equal(s.forced, 0);
  assert(stop(s, 0));
  assert(stop(s, 2));
  return s;
}
