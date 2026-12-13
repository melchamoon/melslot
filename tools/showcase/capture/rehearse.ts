// The fast test follows the exact same shot list as Chrome. Only the
// presentation cues, timing, and the reel-stop positions are left to Chrome.
import assert from "node:assert/strict";
import { decideJudge } from "../../../src/engine/live-judge.ts";
import { checkpoint } from "./checkpoint.ts";
import { judgeRoll, playAward } from "./decisions.ts";
import { showPlan } from "./showplan.ts";
import type { Timeline } from "./plan.ts";
import type { Segment } from "./segments.ts";

export async function rehearse(segment: Segment) {
  const live = checkpoint(segment);
  const start = live.snapshot();
  const play: Timeline["play"] = (flag, options = {}) => {
    const roll = options.rng ?? 0.84;
    const result = options.scene
      ? live.scene(options.scene, roll)
      : live.turn(flag, roll);
    if (options.clip) assert.equal(result.lastClip, options.clip);
    return Promise.resolve(result);
  };
  await showPlan(segment, {
    play,
    choose(kind) {
      assert(decideJudge(live.s, () => judgeRoll[kind]));
      assert.equal(live.s.judge?.kind, kind);
      return playAward(kind, play);
    },
    mark() {},
    wait: () => Promise.resolve(),
    visibleTitle: () => Promise.resolve(),
  });
  return { start, end: live.s };
}
