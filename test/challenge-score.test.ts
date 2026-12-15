import test from "node:test";
import assert from "node:assert/strict";
import { challengeScores } from "../src/challenge-score.ts";
import { songTracks, tracks } from "../src/tracks.ts";

await test("課題曲は16小節で、音源と遊技のテンポが揃う", () => {
  for (const id of Object.values(songTracks)) {
    const { bpm, bars } = challengeScores[id];
    assert.equal(bpm, tracks[id][1]);
    assert.equal(bars.length, 16);
    for (const bar of bars) {
      for (const [step, pitch] of bar.lead) {
        assert(Number.isInteger(step) && step >= 0 && step < 16);
        assert(Number.isInteger(pitch) && pitch >= 0 && pitch < 128);
      }
    }
  }
});
