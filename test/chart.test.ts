import test from "node:test";
import assert from "node:assert/strict";
import { trackNames } from "../src/tracks.ts";
import { initial } from "../src/engine/game.ts";
import {
  chart,
  instruments,
  courses,
  newTake,
  hit,
  points,
  rating,
  expire,
  beatLength,
  bestScore,
  validScores,
} from "../src/chart.ts";
import { nearest, timingRange } from "../src/timing.ts";
await test("11曲2パート3難度の66譜面。全ノーツを正確に叩くと各100万点", () => {
  const s = initial();
  for (const id of trackNames)
    for (const part of instruments) {
      let previous = 0;
      for (let i = 0; i < courses.length; i++) {
        const notes = chart(id, part, i);
        const keys = new Set();
        const take = newTake(notes);
        assert(notes.length > previous);
        previous = notes.length;
        let t = -1;
        for (const n of notes) {
          assert(n.ms >= t && n.ms < beatLength(id) * 64);
          assert([0, 1, 2].includes(n.lane));
          assert(!keys.has(n.lane + "." + n.tick));
          keys.add(n.lane + "." + n.tick);
          t = n.ms;
          assert.equal(hit(take, n.lane, t)?.result, "perfect");
          if (!i) assert.equal(hit(take, n.lane, t), null);
        }
        expire(take, Infinity);
        const key = [id, part, i].join("-");
        assert.equal(points(take), 1000000);
        assert.equal(take.stats.max, notes.length);
        const result = bestScore(s, key, take);
        assert(result.full);
        assert(result.record);
        assert.equal(result.grade, "EXC");
        const silence = newTake(notes);
        assert.equal(expire(silence, Infinity), notes.length);
        assert.equal(points(silence), 0);
        assert.equal(bestScore(s, key, silence).record, false);
        assert.equal(s.scores[key]!.score, 1000000);
        assert.equal(s.scores[key]!.plays, 2);
      }
    }
  assert.equal(Object.keys(s.scores).length, 66);
  assert.deepEqual(validScores(s.scores), s.scores);
});
await test("同じ色の近い音は一番近い未判定の1音だけを消費する", () => {
  const take = newTake(
    [0, 100, 500, 800, 1200].map((ms) => ({
      ms,
      lane: 0,
      tick: 0,
      accent: false,
    })),
  );
  assert.equal(hit(take, 0, 90)?.result, "perfect");
  assert.equal(take.notes[1].result, "perfect");
  assert.equal(take.notes[0].result, undefined);
  assert.equal(expire(take, 133), 1);
  assert.equal(hit(take, 0, 560)?.result, "great");
  assert.equal(hit(take, 0, 701)?.result, "good");
  assert.equal(take.stats.combo, 0);
  assert.equal(hit(take, 2, 1200), null);
  assert.equal(expire(take, 1400), 1);
  assert.equal(rating(points(take)), "D");
});
await test("リール判定は楽器別の拍に合わせて小節をまたぎ、補正値を制限", () => {
  assert.equal(nearest("drum", 0, -0.125), 0.125);
  assert.equal(nearest("guitar", 1, 4.75), 0);
  assert.equal(nearest("drum", 2, 8.125), 0.375);
  assert.equal(nearest("guitar", 2, 2.625), -0.125);
  for (const part of instruments)
    for (const reel of [0, 1, 2])
      for (let sample = -250; sample < 900; sample++) {
        const phase = sample / 100;
        const delta = nearest(part, reel, phase);
        assert(Math.abs(delta) <= 1);
        assert(Math.abs(nearest(part, reel, phase + 4) - delta) < 1e-10);
      }
  assert.equal(timingRange(-250), -250);
  assert.equal(timingRange(251), 0);
});
