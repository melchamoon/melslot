import test from "node:test";
import assert from "node:assert/strict";
import {
  challengeScores,
  songDrums,
  songFrets,
} from "../src/challenge-score.ts";
import { songTracks, tracks } from "../src/tracks.ts";
import { courses } from "../src/chart.ts";

await test("課題曲の16小節を通じて音源と譜面は同じ拍を使い、同時押しは2レーンまで", () => {
  for (const id of Object.values(songTracks)) {
    const { bpm, bars } = challengeScores[id];
    assert.equal(bpm, tracks[id][1]);
    assert.equal(bars.length, 16);
    for (const bar of bars) {
      const melody = bar.lead.map(([step, pitch]) => {
        assert(Number.isInteger(pitch) && pitch >= 0 && pitch < 128);
        return step;
      });
      const drums = [bar.kick, [...bar.snare, ...bar.ghost], bar.hats];
      for (const index of courses.keys()) {
        for (const [pattern, events] of [
          [songDrums(bar, index), drums],
          [
            songFrets(bar, index),
            Array<number[]>(3).fill([...melody, ...bar.chords]),
          ],
        ] as const) {
          const counts = Array<number>(16).fill(0);
          for (const [time, lane] of pattern) {
            assert(Number.isInteger(time) && time >= 0 && time < 16);
            assert(events[lane].includes(time));
            assert(++counts[time] <= 2);
          }
        }
      }
    }
  }
});
