import assert from "node:assert/strict";
import test from "node:test";
import { initial, start, stop } from "../src/engine/game.ts";
import { finalCut, storyLevel } from "../src/engine/hold-story.ts";
import { rushDraw } from "../src/engine/rush.ts";
import { storyLights } from "../src/engine/story-lights.ts";
import type { GameState, Hold } from "../src/engine/types.ts";
import { beforeSettlement, holdScene } from "../src/scene-view.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { sampleStories, sections } from "../tools/story-rates.ts";
import { snapshot } from "./support.ts";

function live(hold: Hold | null = null): GameState {
  return { ...initial(), mode: "rush", phase: "main", left: 42, hold };
}
const reload = (s: GameState) => readTransfer(writeTransfer(snapshot(s))).s;

await test("判定予定のレバーで当選なら緑に進み、赤・虹を経て判定。押し順、取りこぼし、復元で色・カット・権利を変更しない", () => {
  for (const won of [false, true]) {
    let s = live({
      part: 0,
      left: 1,
      total: 3,
      story: "answer",
      peak: 2,
      onWin: 5,
      cutRoll: 52,
    });
    assert.equal(storyLevel(s), 2);
    assert.equal(finalCut(s), "none");
    let calls = 0;
    assert(
      start(s, won ? "melon" : "bell", () => {
        calls++;
        return 0.1;
      }),
    );
    if (won) {
      for (const level of [3, 4, 5]) {
        assert(!s.spin?.rush?.final);
        for (const r of [1, 2, 0]) {
          s = reload(s);
          assert.equal(storyLevel(s), level);
          assert.equal(finalCut(s), "none");
          assert(stop(s, r, 0));
        }
        if (level === 3) assert.equal(s.pay, 0);
        assert.equal(s.verdict, null);
        assert(start(s, "miss"));
      }
    }
    const after = calls;
    for (const index of [1, 2, 0]) {
      assert.equal(storyLevel(s), won ? 5 : 2);
      // A rainbow has already confirmed the win and shows no cut.
      assert.equal(finalCut(s), "none");
      s = reload(s);
      assert.equal(storyLevel(s), won ? 5 : 2);
      assert.equal(finalCut(s), "none");
      assert.equal(s.left, 42);
      assert.equal(calls, after);
      const scene = beforeSettlement(s);
      assert(stop(s, index, 0));
      if (index === 0) holdScene(s, scene);
    }
    assert.equal(finalCut(s), "none");
    assert.equal(s.verdict?.won, won);
    assert.equal(s.scene?.storyLevel, won ? 5 : 2);
    assert.equal(reload(s).scene?.storyLevel, won ? 5 : 2);
    assert.equal(s.judge?.floor, won ? "bonus" : undefined);
    // A loss spends its game behind the failure card, after this check.
    assert.equal(won ? s.resume : s.left, won ? 41 : 42);
  }
});

await test("Vは5G目と決着の6G目が虹。各Gの停止と次レバーの間は前の段階", () => {
  // A fraction of .9 inside each V cell selects the rainbow.
  for (const ticket of [0.00109, 0.00209, 0.00509, 0.00909]) {
    const s = live();
    let calls = 0;
    const draw = rushDraw(s, "strong", () => {
      calls++;
      return ticket;
    });
    assert.equal(calls, 1);
    assert(draw?.hold?.guaranteed);
    s.hold = draw.hold;
    const total = 6;
    assert.equal(s.hold.total, total);
    for (let i = 1; i <= total; i++) {
      assert(start(s, "bell", () => 0.9));
      const current = i === total ? 5 : i;
      assert.equal(storyLevel(s), current);
      if (i !== total) assert.equal(finalCut(s), "none");
      for (const r of [2, 0, 1]) {
        assert.equal(storyLevel(s), current);
        assert(stop(s, r));
      }
      if (i < total) assert.equal(storyLevel(s), i);
    }
    assert(s.verdict?.won && s.verdict.guaranteed);
  }
});

await test("カットインは元の当否と独立に指定可能。赤でもハズレあり、虹なら失敗しない", () => {
  for (const won of [true, false]) {
    const counts = { none: 0, normal: 0, red: 0 };
    for (let n = 0; n < 100; n++) {
      const hold: Hold = {
        part: 0,
        story: "count",
        left: 1,
        total: 2,
        cutRoll: n,
        ...(won ? { right: { floor: "bonus" } } : {}),
      };
      const s = live(hold);
      assert(start(s, "bell"));
      counts[finalCut(s)]++;
      for (const cut of ["none", "normal", "red"] as const) {
        hold.cut = cut;
        assert.equal(finalCut(reload(s)), cut);
      }
      for (const index of [0, 1, 2]) assert(stop(s, index));
      assert.equal(s.verdict?.won, won);
    }
    assert.deepEqual(
      counts,
      won
        ? { none: 10, normal: 40, red: 50 }
        : { none: 60, normal: 35, red: 5 },
    );
  }
});

await test("不正な虹・降格・保存中の演出差替えを拒否。長さ指定の発展は残数を引き継ぐ", () => {
  const h: Hold = {
    part: 1,
    left: 3,
    total: 4,
    story: "answer",
  };
  assert.deepEqual(reload(live(h)).hold, h);
  for (const edits of [
    { peak: 1 },
    { peak: 5 },
    { peak: 5, right: { floor: "bonus" } },
    { peak: 4, onWin: 3 },
    { peak: 6 },
    { cut: "gold" },
    { cutRoll: -1 },
    { cutRoll: 100 },
    { cutRoll: 0.1 },
  ])
    assert.throws(() => reload(live(Object.assign({}, h, edits))));
  const s = live({ ...h, peak: 3, onWin: 5, cutRoll: 15 });
  assert(start(s, "bell"));
  assert(s.spin?.rush?.hold);
  for (const edit of [
    { peak: 4 },
    { onWin: 4 },
    { cutRoll: 14 },
    { cut: "red" },
  ]) {
    const t = structuredClone(s);
    Object.assign(t.spin!.rush!.hold!, edit);
    assert.throws(() => reload(t));
  }
});

await test("全区間・全ランプの組合せで決着色が下がらず、非当選で虹に届かない", () => {
  for (const [phase, , upper] of sections) {
    const s = live();
    s.phase = phase;
    s.upper = upper;
    for (let code = 0; code < 81; code++) {
      s.skills = [1, 3, 9, 27].map((n) => Math.floor(code / n) % 3);
      for (const total of [2, 3, 4, 5] as const)
        for (const u of [0, 0.12, 0.5, 0.77, 0.99, 1 - Number.EPSILON]) {
          const row = storyLights(s, total, false, u);
          assert(row.peak && row.onWin);
          assert(row.peak >= total - 1 && row.peak < 5);
          assert(row.onWin >= row.peak);
        }
    }
  }
});

await test("V確定は強セッション目・中段チェリーとも全区間・乱数を問わず必ず虹まで進む", () => {
  for (const [phase, , upper] of sections) {
    for (const role of ["strong", "middleCherry"] as const) {
      for (let n = 0; n < 200; n++) {
        const s = { ...live(), phase, upper };
        const roll = (n + 0.5) / 200;
        const hold = rushDraw(s, role, () => roll * 0.999)?.hold;
        assert(hold?.guaranteed, role);
        assert.equal(hold.peak, 5);
        assert.equal(hold.total, 6);
        assert.equal(hold.story, "unison");
      }
    }
  }
});

await test("実抽選の書換え込みで外れは青黄緑赤40・30・20・10%、V以外の当選は5・15・25・40・15%。Vは必ず虹。虹を除く各色でなし＜通常＜赤", () => {
  for (const [i, section] of sections.entries()) {
    const result = sampleStories(section, 1, 60_000, 0x4d454c43 + i);
    // Every V adds to the rainbow. The other wins keep the target shares.
    const { normal, all } = result;
    assert(
      all.winShares[4]! > normal.winShares[4]! + 10,
      String(all.winShares),
    );
    for (const j of [0, 1, 2, 3])
      assert(all.winShares[j]! < normal.winShares[j]!, String(all.winShares));
    for (const row of [normal, all]) {
      assert(row.rewrites > 0);
      assert(row.overturns > 0 && row.overturns < row.rewrites);
      assert(
        row.meanUpWin && row.meanUpLoss && row.meanUpWin > row.meanUpLoss + 1,
      );
      assert(row.previous[3] && row.previous[3] < 100);
      assert.equal(row.previous[4], 100);
      assert.deepEqual(row.previous, row.expectation);
      for (const [shares, targets] of [
        [row.lossShares, [40, 30, 20, 10, 0]],
        // Failure card wins keep the losing colour, outside these targets.
        ...(row === normal
          ? ([[row.closingShares, [5, 15, 25, 40, 15]]] as const)
          : []),
      ] as const)
        for (const [j, target] of targets.entries()) {
          const rate = shares[j];
          assert(
            rate !== null && Math.abs(rate - target) <= (target ? 1.5 : 0),
            String(shares),
          );
        }
      // The overall row mixes in the rainbow, which never shows a cut.
      for (const [low, mid, high] of row.cuts.slice(1, 5))
        assert(
          low !== null &&
            mid !== null &&
            high !== null &&
            low < mid &&
            mid < high &&
            high < 100,
        );
      assert.deepEqual(row.cuts[5], [100, null, null]);
    }
  }
});
