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

await test("全STの残り指定は最終色と整合し、虹は赤を飛ばさず、失敗は虹と6Gを選べない", () => {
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
          ["auto", 2, 3, 4, 5],
        );
        assert.deepEqual(
          auto.fields
            .find((f) => f.id === "holdPeak")
            ?.options?.map(([n]) => n),
          ["auto", 1, 2, 3, 4, ...(hold ? [5] : [])],
        );
        for (const peak of hold ? [1, 2, 3, 4, 5] : [1, 2, 3, 4]) {
          const total = peak + 1;
          const choices = { ...input, holdPeak: String(peak) };
          const { fields, data } = describe(flag, choices);
          assert.equal(data.holdTotal, String(total));
          assert.equal(data.holdLeft, String(total));
          const remaining = Array.from(
            { length: total === 6 ? 4 : total },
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
            const debug = debugPreferences({ debug: { force: flag, details } });
            assert.deepEqual(debug.details, details);
          }
        }
      }
    }
  }
});

await test("旧版の短い最終色・V指定は予約時も適用中も青からの長さへ移し、カットを残す", () => {
  for (const [flag, rank] of entries) {
    for (const peak of [1, 2, 3, 4, 5]) {
      for (const v of peak === 5 ? ["off", "on"] : ["off"]) {
        const { data } = describe(flag, {
          rank,
          phase: "main",
          hold: "judge",
          holdPeak: String(peak),
          holdV: v,
          holdCut: "red",
        });
        for (const total of [
          "auto",
          ...Array.from({ length: peak - 1 }, (_, i) => String(i + 2)),
        ]) {
          const details = { ...data, holdTotal: total, holdLeft: "1" };
          if (total === "auto") Reflect.deleteProperty(details, "holdLeft");
          const debug = debugPreferences({
            debug: { force: flag, details, inFlight: { flag, details } },
          });
          assert.deepEqual(debug.details, data);
          assert.deepEqual(debug.inFlight?.details, data);
        }
      }
    }
  }
});

await test("虹の判定への直行や不正な短縮指定は旧予約として扱わない", () => {
  const { data } = describe("hold", { hold: "judge", holdPeak: "5" });
  for (const [holdTotal, holdLeft] of [
    ["6", "1"],
    ["6", "2"],
    ["4", "5"],
    ["2", "0"],
    ["1", "1"],
    ["auto", "1"],
  ]) {
    const details = { ...data, holdTotal, holdLeft };
    const debug = debugPreferences({
      debug: { force: "hold", details, inFlight: { flag: "hold", details } },
    });
    assert.equal(debug.details, undefined);
    assert.equal(debug.inFlight, undefined);
  }
});
