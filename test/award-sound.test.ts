import assert from "node:assert/strict";
import test from "node:test";
import { awardForClip } from "../src/audio.ts";

await test("CZ突入とボーナスを別の音に振り、通常の演奏や特化ゾーンには重ねない", () => {
  assert.equal(awardForClip("session"), "session");
  for (const clip of [
    "bonus",
    "double",
    "episode",
    "blue",
    "premium",
    "countdown",
  ]) {
    assert.equal(awardForClip(clip), "bonus", clip);
  }
  for (const clip of [
    "",
    "live",
    "legend",
    "downbeat",
    "encore",
    "duo",
    "drum",
    "guitar",
    "replay",
  ]) {
    assert.equal(awardForClip(clip), null, clip);
  }
});
