import assert from "node:assert/strict";
import test from "node:test";
import { applyPracticeDetails } from "../src/debug/practice.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { hintColors } from "../src/engine/practice.ts";
import type { Hint } from "../src/engine/types.ts";
import { practiceTake, type PracticeRows } from "../src/practice-takes.ts";

const previous = [1, 0, 2, 0, 0, 0, 0, 0] as const;
await test("1〜7・9〜15Gの点灯だけがカメラを切り替え、白と両端の区切りは切り替えない", () => {
  for (const row of [undefined, previous]) {
    for (let n = 1; n <= 8; n++) {
      const marks: Hint[] = Array(n - 1).fill(0);
      for (const lamp of [0, 1, 2, 3] as const) {
        const take = practiceTake({ marks: [...marks, lamp], previous: row });
        if (!lamp || n === 8) assert.equal(take, undefined);
        else {
          assert.equal(take?.player, row ? "guitar" : "drum");
          assert.equal(take?.color, hintColors[lamp]);
        }
      }
    }
    assert.equal(practiceTake({ marks: [], previous: row }), undefined);
  }
});
await test("同色の連続も角度を交替。両段を通じて寄りを深くし、4回で上限", () => {
  for (const color of [1, 2, 3] as const) {
    const shots = Array.from({ length: 7 }, (_, n) =>
      practiceTake({ marks: Array(n + 1).fill(color) })!,
    );
    for (const [i, shot] of shots.entries()) {
      if (!i) continue;
      assert.notEqual(shot.pan, shots[i - 1].pan);
      if (i < 4) assert(shot.lens > shots[i - 1].lens);
      else assert.equal(shot.lens, shots[3].lens);
    }
    const second = practiceTake({ marks: [0, color], previous })!;
    assert.equal(second.pan, shots[2].pan);
    assert.equal(second.lens, shots[2].lens);
    assert(shots[6].lens <= 1.57);
  }
});
await test("表情カットは赤限定。前半の赤だけを後半の2回目に引き継ぎ、区切りは含めない", () => {
  const reds = [3, 1, 0, 2, 0, 0, 3, 0] as const;
  for (const row of [undefined, previous, reds]) {
    for (const n of [1, 2, 3, 4, 5, 6, 7]) {
      const lead: Hint[] = Array(n - 1).fill(2);
      for (const lamp of [0, 1, 2] as const)
        assert.equal(
          practiceTake({ previous: row, marks: [...lead, lamp] })?.reaction,
          undefined,
        );
      assert.deepEqual(
        practiceTake({ previous: row, marks: [...lead, 3] })?.reaction,
        { cue: row === reds ? "repeat" : "first", eyeX: row ? 71.15 : 30.4 },
      );
      if (lead.length) {
        lead[0] = 3;
        assert.deepEqual(
          practiceTake({ previous: row, marks: [...lead, 3] })?.reaction,
          { cue: "repeat", eyeX: row ? 71.15 : 30.4 },
        );
      }
    }
  }
  const rows = {
    marks: [3] as const,
    previous: [0, 0, 0, 0, 0, 0, 0, 3] as const,
  };
  assert.equal(practiceTake(rows)?.reaction?.cue, "first");
  for (const nextHint of [0, 1, 2, 3] as const) {
    for (const route of ["skip", "short", "retry"]) {
      const future = { ...rows, nextHint, route };
      assert.deepEqual(practiceTake(future), practiceTake(rows));
    }
  }
});
await test("前半の行き先・当落・未停止の次の色に影響されず、公開済みの表示だけを読む", () => {
  const stable: PracticeRows = { marks: [0, 1, 0, 2, 3, 0, 2] };
  const expected = practiceTake(stable);
  for (const prize of ["", "cz", "high"] as const) {
    for (const route of ["short", "skip", "retry"] as const) {
      const s = initial();
      assert(start(s, "practice8", () => 0.98));
      assert(
        applyPracticeDetails(s, "practice8", {
          game: 7,
          hint: 2,
          marks: [...stable.marks],
          prize,
          route,
        }),
      );
      for (const i of [1, 0, 2]) assert(stop(s, i));
      assert(start(s, "miss", () => 0.98));
      for (const i of [0, 1]) {
        assert(stop(s, i));
        assert.equal(practiceTake(s.cue!.course!), undefined);
      }
      assert(stop(s, 2));
      const exposed = s.cue!.course!;
      const before = structuredClone(exposed);
      assert.deepEqual(practiceTake(exposed), expected);
      assert.deepEqual(exposed, before);
      assert(start(s, "miss", () => 0.98));
      assert.deepEqual(practiceTake(s.cue!.course!), expected);
      assert.equal(practiceTake(s.spin!.cue!.course!), undefined);
    }
  }
});
