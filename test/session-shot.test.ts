import assert from "node:assert/strict";
import test from "node:test";
import { sessionRoom, sessionShot } from "../src/session-shot.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { prepareCZ } from "../src/engine/session-cz.ts";
import type { Party } from "../src/engine/types.ts";

await test("奏者の立ち位置は和楽器でのみ入れ替わり、他の場面にはカットを載せない", () => {
  for (const mode of ["normal", "rush", "bonus", "legend"] as const)
    assert.equal(sessionRoom({ mode, high: true }), null);
  for (const [mode, high, room, lead] of [
    ["cz", false, "studio", "right"],
    ["cz", true, "high", "right"],
    ["extra", false, "paper", "left"],
    ["extra", true, "paper", "left"],
  ] as const) {
    assert.equal(sessionRoom({ mode, high }), room);
    assert.deepEqual(sessionShot(room, "M", 1), { lead, shot: "solo" });
    assert.deepEqual(sessionShot(room, "N", 1), {
      lead: lead === "right" ? "left" : "right",
      shot: "solo",
    });
    assert.equal(sessionShot(room, "M", 2).shot, "reply");
    assert.equal(sessionShot(room, "M", 3).shot, "together");
  }
});

function play(kind: Party, lock: 2 | 3, result: "now" | "miss") {
  const s = initial();
  prepareCZ(s, { game: 4, kind, lock, actor: "N", color: "blue", result });
  assert(start(s, "miss", () => 0.99));
  const room = sessionRoom(s);
  assert(room);
  const frames = [];
  for (const key of [2, 0, 1]) {
    const spin = s.spin!;
    const step = spin.stopped.length + 1;
    if (step <= (spin.lock ?? 0) && spin.session?.actor)
      frames.push(sessionShot(room, spin.session.actor, step));
    assert(stop(s, key));
  }
  return { frames, won: s.verdict?.won === true };
}
await test("同じ段階の見せ方は当落・次のロックを先取りせず、スキルや役を参照しない", () => {
  for (const kind of ["cz", "high", "extra"] as const) {
    const miss = play(kind, 2, "miss");
    const win = play(kind, 2, "now");
    const third = play(kind, 3, "now");
    assert(!miss.won);
    assert(win.won);
    assert(third.won);
    assert.equal(miss.frames.length, 2);
    assert.equal(third.frames.length, 3);
    assert.deepEqual(miss.frames, win.frames);
    assert.deepEqual(miss.frames, third.frames.slice(0, 2));
  }
});
