import test from "node:test";
import assert from "node:assert/strict";
import { initial } from "../src/engine/game.ts";
import { gameZone } from "../src/engine/zone.ts";
import { musicPlan } from "../src/zone-music.ts";
import { atTracks, trackNames } from "../src/tracks.ts";

await test("チャンス演出とBGMは非公開の高確を明かさない", () => {
  const s = initial();
  const current = () => [gameZone(s), musicPlan(s).track];
  assert.deepEqual(current(), ["normal", "normal"]);
  s.boost = 20;
  s.secret = true;
  assert.deepEqual(current(), ["normal", "normal"]);
  s.secret = false;
  assert.deepEqual(current(), ["normal", "normal"]);
  s.boost = 0;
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
  for (const setlist of ["auto", ...atTracks] as const) {
    s.setlist = setlist;
    s.mode = "extra";
    assert.deepEqual(current(), ["cz", "cz"]);
    for (const upper of [false, true]) {
      s.upper = upper;
      const expected =
        setlist === "auto" ? (upper ? "upper" : "rush") : setlist;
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
  }
  assert.equal(trackNames.length, 11);
});
