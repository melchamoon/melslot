// Saved starts are produced by wagering through the local game, including
// its last-stop settlement and the same preset handlers as the cabinet.
import assert from "node:assert/strict";
import { initial, stop, borrow, broke } from "../../../src/engine/game.ts";
import { roles } from "../../../src/engine/rules.ts";
import { decideJudge } from "../../../src/engine/live-judge.ts";
import { beforeSettlement, holdScene } from "../../../src/scene-view.ts";
import { startDebug, finishDebug } from "../../../src/debug/draw.ts";
import { describe } from "../../../src/debug/draw-plans.ts";
import { debugPreferences } from "../../../src/debug/preferences.ts";
import { highlights, unavailable } from "../../../src/debug/scenes.ts";
import { restore } from "../../../src/storage.ts";

import type { Flag, GameState, JudgeKind } from "../../../src/engine/types.ts";
import type { Draft } from "../../../src/debug/draw-fields.ts";
import type { Segment } from "./segments.ts";
import { splitRoll, type Action, type Roll } from "./plan.ts";

const scenes = highlights().flatMap((group) => group.scenes);
export function sceneRequest(id: string) {
  const request = scenes.find((scene) => scene.id === id);
  assert(request, "Unknown scene " + id);
  return request;
}
export class Checkpoint {
  s = initial();
  debug = debugPreferences();
  count = 0;
  onInput?: (s: GameState, step: number) => void;
  turn(flag: Action, roll: Roll = 0.94, details?: Draft) {
    const { s, debug } = this;
    if (broke(s)) borrow(s);
    debug.force = flag;
    if (details && flag) {
      const config = describe(flag, details);
      assert(config.plan, flag);
      debug.details = config.data;
      for (const [k, v] of Object.entries(details))
        assert.equal(debug.details[k], v, flag + " " + k);
    } else delete debug.details;
    const [initialRoll, rest] = splitRoll(roll);
    let calls = 0;
    assert(
      startDebug(s, debug, () => (calls++ ? rest : initialRoll)),
      flag + " lever",
    );
    delete s.scene;
    assert(s.spin);
    this.onInput?.(s, 1);
    for (const reel of s.spin.nav ?? [0, 1, 2]) {
      const before = s.spin.stopped.length === 2 ? beforeSettlement(s) : null;
      const step = s.spin.stopped.length + 2;
      assert(stop(s, reel), flag + " stop " + reel);
      this.onInput?.(s, step);
      if (!s.spin) {
        finishDebug(s, debug);
        if (before) holdScene(s, before);
      }
    }
    this.count++;
    assert(!s.spin);
    return s;
  }
  scene(id: string, roll: Roll = 0.93) {
    const { flag, details } = sceneRequest(id);
    assert(!unavailable(this.s, flag));
    return this.turn(flag, roll, details);
  }
  ready(kind: JudgeKind) {
    assert.equal(this.s.judge?.step, "ready");
    assert(decideJudge(this.s, () => 0.91, kind));
    assert.equal(this.s.judge?.kind, kind);
  }
  warm(turns: number) {
    for (let i = 0; i < turns; i++) this.turn("miss");
    assert.equal(this.s.games, turns);
    assert(!this.s.hold && !this.s.cue && !this.s.park);
    return this;
  }
  snapshot() {
    const raw = JSON.stringify({
      s: this.s,
      debug: this.debug,
      sound: false,
      levels: { music: 0, fx: 0 },
    });
    const checked = restore({ getItem: () => null }, raw);
    assert(checked?.s && !checked.recovered, "invalid snapshot");
    const s = checked.s;
    for (const key of [
      "mode",
      "phase",
      "games",
      "coins",
      "left",
      "bonusType",
      "since",
      "boost",
      "upper",
      "manualBet",
      "judge",
      "park",
      "cue",
      "verdict",
      "hold",
      "track",
      "bonusProgress",
      "scene",
      "points",
    ] as const)
      assert.deepEqual(s[key], this.s[key], "restored " + key);
    assert.equal(this.count, s.games);
    return checked;
  }
}
export type Snapshot = ReturnType<Checkpoint["snapshot"]>;
export const driveBeats: readonly [Flag, number][] = [
  ["miss", 0.42],
  ["miss", 0.5],
  ["strong", 0.5],
  ["miss", 0.12],
  ["replay", 0.31],
  ["miss", 0.77],
  ["miss", 0.21],
  ["miss", 0.98],
];

// The short film follows a low addition, the exact 100-medal boundary,
// and an ordinary paying bell. Keep the end card on the same play history.
export const drivePayouts: readonly [Flag, number][] = [
  ["cherry", 0.4],
  ["strong", 0.46],
  ["bell", 0.19],
];

function playUnison(live: Checkpoint, roll: number) {
  // A fraction of .9 inside the V cell selects the rainbow, a 6G story.
  live.turn("strong", 0.43069);
  assert(live.s.hold?.guaranteed && live.s.hold.story === "unison");
  const { total } = live.s.hold;
  assert.equal(total, 6);
  for (let i = 0; i < total; i++) live.turn("miss", roll);
  assert.equal(live.s.verdict?.kind, "judge");
}

// A continuous chain of actual draws behind the short film's time cuts.
// Advance only the omitted games. The editor never sets a summary, award,
// marker, chain, balance, or remaining count in the state.
function encore(live: Checkpoint, segment: Segment) {
  live.warm(13).scene("high", 0.84);
  for (let i = 0; i < 7; i++) live.turn("bell", 0.81);
  assert.equal(live.s.bonusResult?.paid, 105);
  live.turn("miss", 0.55);
  if (segment === "promise") return live;
  playUnison(live, 0.97);
  live.turn("miss");
  live.turn("miss");
  live.ready("double");
  for (let i = 0; i < 14; i++) live.turn("bell", 0.53);
  assert.equal(live.s.bonusResult?.paid, 210);
  live.turn("miss", 0.78);
  live.scene("drive", 0.3);
  assert.equal(live.s.verdict?.kind, "legend");
  if (segment === "drive") return live;
  live.turn("miss", 0.42);
  assert.equal(live.s.legend?.gains, 0);
  for (const [role, rng] of driveBeats) live.turn(role, rng);
  assert.equal(live.s.legend?.total, 1350);
  for (const [role, rng] of drivePayouts) live.turn(role, rng);
  const toEnd = Math.ceil(live.s.left / roles.bell[1]);
  for (let i = 0; i < toEnd; i++) live.turn("bell", 0.19);
  assert(live.s.upper && live.s.phase === "main");
  assert.equal(live.s.left, 50);
  for (let i = 0; i < 57; i++) live.turn("miss");
  assert.equal(live.s.phase, "st");
  assert.equal(live.s.left, 3);
  return live;
}

export function checkpoint(segment: Segment) {
  const live = new Checkpoint();
  if (segment === "intro") return live.warm(47);
  if (segment === "curtain") return live.warm(39);
  if (segment === "hands") return live.warm(42);
  if (segment === "stick") return live.warm(43);
  if (segment === "park") return live.warm(21);
  if (segment === "lock") return live.warm(13);
  if (["promise", "drive", "ending"].includes(segment))
    return encore(live, segment);
  if (segment === "late") {
    live.warm(37).turn("fail16", 0.9, { track: "guitar" });
    const sequence = [0.21, 0.89, 0.96, 0.99, 0.32, 0.35, 0.78, 0.74];
    // The backstage run has one earlier EXCELLENT in its first row. The
    // same engine carries it forward and selects the repeat reaction.
    for (let i = 0; i < 14; i++)
      live.turn("miss", i === 2 ? 0.999 : sequence[i % sequence.length]);
    live.s.manualBet = true;
    assert.equal(live.s.cue?.left, 2);
    assert.equal(live.s.cue?.course?.previous?.length, 8);
    return live;
  }
  assert(["double", "festival", "premium", "story", "red"].includes(segment));
  const upper = segment === "premium";
  const phase = segment === "story" ? "st" : "main";
  const left =
    segment === "story"
      ? 7
      : segment === "double"
        ? 50
        : segment === "festival"
          ? 1
          : 38;
  const track = upper ? "guitar" : "drum";
  live
    .warm(38)
    .turn(upper ? "top" : "at", 0.4, { phase, left: String(left), track });
  assert.equal(live.s.left, left);
  if (segment === "red" || upper || segment === "story") {
    playUnison(live, 0.93);
    if (upper) return live;
    live.turn("miss", 0.91);
    live.turn("miss", 0.95);
    if (segment === "red") return live;
    live.ready("double");
    assert.equal(live.s.left, 200);
    assert.equal(live.s.amount, null);
    for (let i = 0; i < 20 && live.s.left > 15; i++) live.turn("bell", 0.61);
    assert.equal(live.s.bonusProgress?.paid, 195);
  }
  return live;
}
