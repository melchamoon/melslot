import { test } from "node:test";
import assert from "node:assert/strict";
import { trackNames } from "../src/tracks.ts";
import { color, skillBook, valueFor, level } from "../src/skill.ts";
await test("演奏スキルは各曲で最高の1譜面だけを採用し、ドラムとギターは独立", () => {
  const records = {
    "normal-drum-0": { score: 1000000 },
    "normal-drum-1": { score: 650000 },
    "normal-drum-2": { score: 599999 },
  };
  const drum = skillBook(records, "drum");
  assert.equal(drum.value, 4342);
  assert.equal(drum.sets[1][0].course, 1);
  assert.equal(skillBook(records, "guitar").value, 0);
  assert.equal(valueFor(451, 599999), 0);
  assert.equal(valueFor(451, 600000), 5412);
  assert.equal(valueFor(451, 999999), 9019);
});
await test("両パートとも定番3枠・新曲2枠が最高難度で虹まで届く", () => {
  for (const part of ["drum", "guitar"] as const) {
    const scores: Record<string, { score: number }> = {};
    for (const track of trackNames) {
      for (let i = 0; i < 3; i++) {
        const lv = level(track, part, i);
        assert(lv >= 100 && lv <= 999);
        if (i) assert(lv > level(track, part, i - 1));
        scores[[track, part, i].join("-")] = { score: 1000000 };
      }
    }
    const book = skillBook(scores, part);
    assert.equal(book.tint, "rainbow");
    assert.equal(book.next, undefined);
    assert.deepEqual(
      book.sets.map((set) => set.filter((e) => e.active).length),
      [2, 3],
    );
    assert.equal(
      book.value,
      20 *
        book.sets
          .flat()
          .filter((r) => r.active)
          .reduce((n, r) => n + r.lv, 0),
    );
    assert(book.sets.flat().every((r) => r.course === 2));
  }
  assert.equal(color(58999).tint, "silver");
  assert.equal(color(59000).tint, "gold");
  assert.equal(color(67999).tint, "gold");
  assert.equal(color(68000).tint, "rainbow");
});
import { rehearsal } from "../src/practice.ts";
import { chart, beatLength } from "../src/chart.ts";
await test("区間練習は全曲で重複や小節抜けなし。速度とミラーに追従する", () => {
  for (const id of trackNames)
    for (const part of ["drum", "guitar"] as const)
      for (let c = 0; c < 3; c++) {
        const all = chart(id, part, c);
        const regular = rehearsal(id, part, c);
        assert(!regular.drill);
        assert.equal(regular.notes.length, all.length);
        let count = 0;
        for (let section = 0; section < 4; section++) {
          const phrase = rehearsal(id, part, c, {
            section,
            rate: 0.8,
            mirror: true,
          });
          assert(phrase.drill);
          assert.equal(phrase.start, section * 4);
          assert.equal(phrase.bars, 4);
          assert(phrase.notes.length > 0);
          for (const n of phrase.notes) {
            const orig = all[count++];
            assert.equal(n.tick, orig.tick - 64 * section);
            assert.equal(n.lane, 2 - orig.lane);
            assert(
              Math.abs(n.ms * 0.8 + 16 * section * beatLength(id) - orig.ms) <
                1e-7,
            );
            assert(n.ms >= 0 && n.ms < phrase.step * 16);
          }
        }
        assert.equal(count, all.length);
      }
});
