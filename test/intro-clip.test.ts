import test from "node:test";
import assert from "node:assert/strict";
import { initial, start, stop, maxBet } from "../src/engine/game.ts";
import { deferredMovie, introClip } from "../src/intro-clip.ts";
import { soundtrack } from "../src/audio.ts";
import { songTracks } from "../src/tracks.ts";
import { practiceCheckpoint } from "../src/engine/practice.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { snapshot } from "./support.ts";
import {
  beforeSettlement,
  displayedScene,
  holdScene,
} from "../src/scene-view.ts";
import { applyPracticeDetails } from "../src/debug/practice.ts";
import type { GameState, Flag } from "../src/engine/types.ts";

function lever(s: GameState, flag: Flag | "" = "miss") {
  const held = s.scene ? s.lastClip : "";
  assert(start(s, flag, () => 0.98));
  delete s.scene;
  return introClip(s, held);
}
function finish(s: GameState) {
  const before = beforeSettlement(s);
  for (const i of [2, 0, 1]) assert(stop(s, i));
  holdScene(s, before);
}
await test("練習の8・16GからBETまで曲を伏せ、楽曲1G目だけに導入とBGMを同期", () => {
  for (const game of [8, 16])
    for (const track of ["drum", "guitar", "duo"] as const) {
      let s = initial();
      assert.equal(lever(s, "practice8"), "");
      assert(applyPracticeDetails(s, "practice8", { game: game - 1, track }));
      finish(s);
      assert.equal(soundtrack(s), "normal");
      assert(maxBet(s));
      assert.equal(introClip(s, s.lastClip), "");
      assert.equal(soundtrack(s), "normal");
      assert.equal(lever(s), "");
      assert.equal(soundtrack(s), "chance");
      finish(s);
      assert.equal(soundtrack(s), "chance");
      assert.equal(lever(s), "");
      assert.equal(soundtrack(s), "chance");
      assert(practiceCheckpoint(s));
      assert.equal(s.cue!.left, 1);
      assert.equal(s.spin?.cue?.left, 3);
      finish(s);
      assert.equal(s.lastClip, track);
      assert.equal(s.movies[track], 1);
      assert.equal(soundtrack(s), "chance");
      assert(practiceCheckpoint(displayedScene(s)));
      assert(maxBet(s));
      s = readTransfer(writeTransfer(snapshot(s))).s;
      assert(practiceCheckpoint(displayedScene(s)));
      assert.equal(soundtrack(s), "chance");
      assert.equal(introClip(s, s.lastClip), "");
      for (let left = 3; left; left--) {
        assert.equal(lever(s), left === 3 ? track : "");
        assert.equal(soundtrack(s), songTracks[track]);
        assert.equal(s.cue!.left, left);
        finish(s);
      }
      assert.equal(s.mode, "cz");
      assert.equal(s.lastClip, "session");
      assert.equal(soundtrack(s), songTracks[track]);
      assert(!deferredMovie(s.lastClip));
      assert.deepEqual(s.verdict, { won: true, kind: "cz", clip: "session" });
      assert.equal(lever(s), "");
      assert.equal(soundtrack(s), "cz");
      assert(s.spin?.verdict?.won);
    }
});

await test("8G通過は練習のまま。アンコールと直接の楽曲は保留があるときだけ再生する", () => {
  const s = initial();
  lever(s, "practice16");
  assert(applyPracticeDetails(s, "practice16", { game: 8, route: "skip" }));
  finish(s);
  assert.equal(lever(s), "");
  assert.equal(soundtrack(s), "chance");
  finish(s);
  assert.equal(s.cue?.course?.target, 16);
  assert(!s.scene);
  lever(s, "songGuitar");
  finish(s);
  assert.equal(lever(s), "guitar");
  assert.equal(introClip(s, ""), "");
  finish(s);
  const at: GameState = { ...initial(), mode: "rush", phase: "main", left: 35 };
  lever(at);
  assert.equal(introClip(at, "encore"), "encore");
  assert.equal(introClip(at, ""), "");
  for (const key of [
    "session",
    "bonus",
    "double",
    "blue",
    "episode",
    "countdown",
    "premium",
    "live",
    "legend",
    "finale",
  ] as const)
    assert(!deferredMovie(key), key);
});
