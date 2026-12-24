import assert from "node:assert/strict";
import { test } from "node:test";
import {
  performances,
  started,
  substitutes,
  undecided,
} from "../tools/performance/coverage.ts";
import { scenes } from "../tools/performance/scenes.ts";

await test("デバッグメニューの演出を、性能の計測から漏らさない", () => {
  const missing = undecided(performances, scenes);
  assert(
    !missing.length,
    [
      "性能の計測に無い演出があります: " + missing.join("、"),
      "tools/performance/scenes.ts に場面を足してください。",
      "ほかの場面と負荷が変わらないなら、tools/performance/coverage.ts の substitutes に理由を書いてください。",
      "手順: docs/performance.md",
    ].join("\n"),
  );
});

await test("新しい演出は、場面か代わりの場面を決めるまで漏れとして出る", () => {
  const offered = new Map([
    ["flag:omen", "予告"],
    ["flag:melon", "スイカ"],
    ["flag:new", "新しい演出"],
  ]);
  assert.deepEqual(undecided(offered, scenes), ["新しい演出（flag:new）"]);
  const without = scenes.filter(({ id }) => id !== "omen");
  assert.deepEqual(undecided(offered, without), [
    "予告（flag:omen）",
    "新しい演出（flag:new）",
  ]);
});

await test("代わりの場面の一覧に、無くなった演出・無い場面・計測済みの演出を残さない", () => {
  const measured = new Set(scenes.flatMap(started));
  const keys = substitutes.flatMap((one) => one.keys);
  assert.equal(new Set(keys).size, keys.length);
  for (const key of keys) {
    assert(performances.has(key), `デバッグメニューに無い演出です: ${key}`);
    assert(!measured.has(key), `場面があるので理由は不要です: ${key}`);
  }
  for (const { scene, why } of substitutes) {
    assert(
      scenes.some(({ id }) => id === scene),
      `無い場面です: ${scene}`,
    );
    assert(why, scene);
  }
});
