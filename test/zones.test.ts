import test from "node:test";
import assert from "node:assert/strict";
import { initial } from "../src/engine/game.ts";
import { gameZone } from "../src/engine/zone.ts";
import { musicPlan } from "../src/zone-music.ts";
import { trackNames } from "../src/tracks.ts";

await test("高確の区分は通常のまま専用曲に替え、練習と課題曲で切り替える", () => {
  const s = initial();
  const current = () => [gameZone(s), musicPlan(s).track];
  assert.deepEqual(current(), ["normal", "normal"]);
  s.boost = 20;
  s.boostView = "stage";
  assert.deepEqual(current(), ["normal", "normal"]);
  assert.equal(musicPlan(s).mode, "training");
  s.boost = 0;
  s.boostView = "";
  s.cue = {
    track: "duo",
    left: 8,
    prize: "cz",
    course: { target: 8, route: "short", marks: [] },
  };
  assert.deepEqual(current(), ["chance", "chance"]);
  for (const [track, title] of [
    ["duo", "songDuo"],
    ["guitar", "songGuitar"],
    ["drum", "songDrum"],
  ] as const) {
    s.cue = { track, left: 3, prize: "cz" };
    assert.deepEqual(current(), ["chance", title]);
  }
});
await test("上位ATからボーナスに入ったときもATの選曲を引き継がない", () => {
  const s = initial();
  const current = () => [gameZone(s), musicPlan(s).track];
  s.mode = "extra";
  assert.deepEqual(current(), ["cz", "cz"]);
  for (const upper of [false, true]) {
    s.upper = upper;
    const expected = upper ? "upper" : "rush";
    s.mode = "rush";
    assert.deepEqual(current(), ["at", expected]);
    s.mode = "bonus";
    s.bonusType = "opening";
    assert.deepEqual(current(), ["at", expected]);
    s.bonusType = "bonus";
    assert.deepEqual(current(), ["bonus", "bonus"]);
    s.mode = "legend";
    assert.deepEqual(current(), ["bonus", "legend"]);
  }
  assert.equal(trackNames.length, 7);
});
