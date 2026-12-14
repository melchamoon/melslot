import assert from "node:assert/strict";
import test from "node:test";
import { judgeGlow, judgeGlows } from "../src/judge-glow.ts";

function share(kind: "bonus" | "double") {
  const seen = new Map<string, number>();
  for (let i = 0; i < 1000; i++) {
    const tone = judgeGlow(kind, () => (i + 0.5) / 1000)!;
    seen.set(tone, (seen.get(tone) ?? 0) + 1);
  }
  return Object.fromEntries(seen);
}

void test("7を決める逆回転の導光板: シングルは白・青、ダブルは緑・赤が出やすく、虹はダブル確定", () => {
  for (const kind of ["bonus", "double"] as const)
    assert.equal(
      judgeGlows[kind].reduce((sum, [, w]) => sum + w, 0),
      100,
    );
  assert.deepEqual(share("bonus"), {
    white: 450,
    blue: 400,
    green: 100,
    red: 50,
  });
  assert.deepEqual(share("double"), {
    white: 100,
    blue: 150,
    green: 350,
    red: 350,
    rainbow: 50,
  });
  assert.equal(
    judgeGlow("double", () => 0.9999),
    "rainbow",
  );
  assert.equal(
    judgeGlow("bonus", () => 0.9999),
    "red",
  );
  let drawn = 0;
  assert.equal(
    judgeGlow("blue", () => drawn++),
    undefined,
  );
  assert.equal(drawn, 0);
});
