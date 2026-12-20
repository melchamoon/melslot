import assert from "node:assert/strict";
import { test } from "node:test";
import { describe } from "../src/debug/draw-plans.ts";
import { debugPreferences } from "../src/debug/preferences.ts";
import { initial } from "../src/engine/game.ts";
import { validStory, withStory } from "../src/engine/hold-story.ts";

const entries = [
  ["at", "at"],
  ["hold", "at"],
  ["top", "top"],
  ["hold", "top"],
] as const;

await test("全STで赤はチャージ3Gだけ選べて失敗は虹を選べない", () => {
  for (const [flag, rank] of entries) {
    for (const phase of ["intro", "main", "st"]) {
      if (rank === "top" && phase === "intro") continue;
      for (const hold of ["judge", ""]) {
        const input = { phase, rank, hold };
        const auto = describe(flag, input);
        assert.deepEqual(
          auto.fields
            .find((f) => f.id === "holdTotal")
            ?.options?.map(([n]) => n),
          ["auto", 2, 3, 4],
        );
        assert.deepEqual(
          auto.fields
            .find((f) => f.id === "holdPeak")
            ?.options?.map(([n]) => n),
          ["auto", 1, 2, 3, 4, ...(hold ? [5] : [])],
        );
        for (const peak of hold ? [1, 2, 3, 4, 5] : [1, 2, 3, 4]) {
          for (const total of [2, 3, 4]) {
            const choices = {
              ...input,
              holdTotal: String(total),
              holdPeak: String(peak),
            };
            const { fields, data } = describe(flag, choices);
            assert.equal(
              data.holdPeak,
              peak === 4 && total < 4 ? "auto" : String(peak),
            );
            assert.equal(data.holdTotal, String(total));
            assert.equal(data.holdLeft, String(total));
            const remaining = Array.from(
              { length: total },
              (_, i) => total - i,
            );
            assert.deepEqual(
              fields.find((f) => f.id === "holdLeft")?.options?.map(([n]) => n),
              remaining,
            );
            for (const left of remaining) {
              const details = { ...data, holdLeft: String(left) };
              const { plan } = describe(flag, details);
              assert(plan?.zone === "at" && plan.hold);
              assert.equal(plan.phase, phase);
              assert.equal(plan.upper, rank === "top");
              assert.equal(plan.hold.left, left);
              assert(validStory(withStory(initial(), plan.hold)));
              const debug = debugPreferences({
                debug: { force: flag, details },
              });
              assert.deepEqual(debug.details, details);
            }
          }
        }
      }
    }
  }
});

await test("旧演出の長さと不正な残数は読み込まない", () => {
  const { data } = describe("hold", { hold: "judge", holdPeak: "5" });
  for (const [holdTotal, holdLeft] of [
    ["6", "1"],
    ["6", "2"],
    ["4", "5"],
    ["2", "0"],
    ["1", "1"],
  ]) {
    const details = { ...data, holdTotal, holdLeft };
    const debug = debugPreferences({
      debug: { force: "hold", details, inFlight: { flag: "hold", details } },
    });
    assert.equal(debug.details, undefined);
    assert.equal(debug.inFlight, undefined);
  }
});

await test("総G数が自動で赤を予約すると、チャージ3Gと必殺技1Gになる", () => {
  const { plan } = describe("hold", { hold: "judge", holdPeak: "4" });
  assert(plan?.zone === "at" && plan.hold);
  const h = withStory(initial(), plan.hold);
  assert.equal(h.peak, 4);
  assert.equal(h.total, 4);
  assert.equal(h.left, 4);
});
