import assert from "node:assert/strict";
import { test } from "node:test";
import {
  performances,
  started,
  substitutes,
  undecided,
} from "../tools/performance/coverage.ts";
import { startDebug, stopDebug } from "../src/debug/draw.ts";
import { choices } from "../src/debug/parody.ts";
import { awaitsJudge } from "../src/engine/live-judge.ts";
import { restoreGameState } from "../src/save-state.ts";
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

await test("中段チェリーの試写を最後まで進め、確定画面か払い出しへの復帰を測る", () => {
  for (const key of Object.keys(choices)) {
    const scene = scenes.find((one) => started(one).includes("parody:" + key));
    assert(scene, key);
    const seed = scene.seed();
    const s = restoreGameState(seed.s);
    for (let turn = 1; turn <= scene.levers; turn++) {
      assert(
        startDebug(s, seed.debug, () => 0.93),
        key,
      );
      if (turn < scene.levers) {
        assert.equal(s.parody?.id, key === "mai" ? "shop" : key, key);
        assert.equal(s.parody?.turn, turn, key);
      } else assert.equal(s.parody, undefined, key);
      for (const reel of s.spin?.nav ?? [0, 1, 2])
        assert(stopDebug(s, seed.debug, reel), key);
    }
    if (key === "shop" || key === "mai") assert.equal(s.mode, "bonus", key);
    else assert(awaitsJudge(s), key);
  }
});

await test("DUAL BONUS の上乗せがパロディで隠れない", () => {
  for (const id of ["pay", "pay-500"]) {
    const { s, debug } = scenes.find((scene) => scene.id === id)!.seed();
    const state = restoreGameState(s);
    assert(startDebug(state, debug, () => 0.93));
    assert.equal(state.parody, undefined);
    assert.equal(state.spin?.value, debug.payNote);
  }
});
