import assert from "node:assert/strict";
import type { Timeline, Roll } from "./plan.ts";
import type { HoldStory } from "../../../src/engine/types.ts";
export async function runStory(
  play: Timeline["play"],
  flag: "" | "strong",
  rng: Roll,
  name: HoldStory,
  total: number,
  outcome?: string,
) {
  const first = await play(flag, {
    rng,
    pre: 780,
    tick: 320,
    end: 1200,
    input: "buttons",
  });
  if (!flag)
    assert(first.replay && first.hold?.part === 0 && !first.hold.guaranteed);
  assert.equal(first.hold?.story, name);
  assert.equal(first.hold?.total, total);
  const caption = {
    count: "消えたカウント",
    answer: "アドリブの応酬",
    unison: "最後のユニゾン",
  }[name];
  if (outcome) assert(first.hold?.guaranteed);
  let last;
  for (let i = 0; i < total; i++) {
    last = await play("miss", {
      rng: 0.93,
      pre: i === 0 ? 1580 : 945,
      tick: 245,
      end: i === total - 1 ? 1140 : 595,
      launch: i === 0 ? ["物語・" + caption, null] : null,
    });
  }
  if (outcome) assert.equal(last?.verdict?.kind, outcome);
  else
    assert.deepEqual(last?.verdict, { won: false, kind: "hold", story: name });
  return last;
}
