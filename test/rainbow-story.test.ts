import assert from "node:assert/strict";
import test from "node:test";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import {
  enteringStory,
  finalCut,
  storyLevel,
} from "../src/engine/hold-story.ts";
import { finalLeverCue } from "../src/engine/signal.ts";
import type { GameState, Hold } from "../src/engine/types.ts";
import { lockCabinet } from "../src/release.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { snapshot } from "./support.ts";

function open(): Hold {
  return {
    part: 0,
    left: 2,
    total: 2,
    peak: 1,
    onWin: 5,
    story: "count",
    cut: "red",
  };
}

function live(hold: Hold): GameState {
  return { ...initial(), mode: "rush", phase: "main", left: 17, hold };
}

const reload = (s: GameState) => readTransfer(writeTransfer(snapshot(s))).s;
function finish(s: GameState) {
  for (const i of [2, 0, 1])
    if (s.spin && !s.spin.stopped.includes(i)) assert(stop(s, i));
}

await test("青の判定予定で中段チェリー。追加GのBET・再遊技・上乗せを実役どおり一度ずつ精算", () => {
  for (const [phase, upper, resume] of [
    ["intro", false, 50],
    ["main", false, 16],
    ["main", true, 16],
    ["st", false, 10],
    ["st", true, 10],
  ] as const) {
    let s = live(open());
    s.phase = phase;
    s.upper = upper;
    if (phase === "st") s.left = 7;
    const timer = s.left;
    s.manualBet = true;
    const roles = [
      "miss",
      "middleCherry",
      "replay",
      "bell",
      "strong",
      "miss",
    ] as const;
    const pays = [0, 2, 0, 15, 1, 0];
    for (const [i, role] of roles.entries()) {
      assert.equal(enteringStory(s), i === 0 ? "count" : undefined);
      assert.equal(s.replay, i === 3);
      if (!s.replay) assert(maxBet(s));
      assert(!maxBet(s));
      s = reload(s);
      assert(start(s, role, () => 0.98));
      assert.equal(!!s.spin?.rush?.final, i === 5);
      assert.equal(finalLeverCue(s), i === 5 ? "buildUp" : "");
      assert.equal(s.hold?.total, i ? 6 : 2);
      assert.equal(s.verdict, null);
      assert.equal(s.hits, 0);
      assert.equal(s.left, timer);
      assert(!start(s, role));
      for (const reel of [2, 0, 1]) {
        s = reload(s);
        assert.equal(storyLevel(s), Math.min(5, i + 1));
        assert.equal(finalCut(s), "none");
        assert(stop(s, reel));
        assert(!stop(s, reel));
      }
      assert.equal(s.games, i + 1);
      assert.equal(s.pay, pays[i]);
      if (i < 5) assert.equal(s.verdict, null);
    }
    assert.equal(s.totalIn, 15);
    assert.equal(s.totalOut, 18);
    assert.equal(s.coins, 503);
    assert.equal(s.hits, 1);
    assert.equal(s.resume, resume);
    assert.equal(s.judge?.floor, "double");
    assert(s.judge?.middle);
    assert.equal(s.judge.boost, 1);
    assert.equal(s.upperTicket, !upper);
    assert.equal(s.points, 1000);
    assert.equal(s.verdict?.kind, "judge");
  }
});

await test("本番へ移した未精算の強制書換えは延長も解除し、元の賭けでボーナスなしの決着ができる", () => {
  for (const free of [false, true]) {
    const h = open();
    h.left = 1;
    const s = live(h);
    s.replay = free;
    assert(start(s, "strong"));
    assert(stop(s, 1));
    assert.equal(storyLevel(s), 2);
    assert.equal(s.hold?.total, 6);
    assert(!s.hold?.right);
    const t = reload(s);
    lockCabinet(t);
    assert.deepEqual(t.hold, h);
    assert.equal(t.spin, null);
    assert.equal(t.bet, !free);
    assert.equal(t.replay, free);
    const restored = reload(t);
    assert(start(restored, "miss"));
    assert.equal(storyLevel(restored), 1);
    finish(restored);
    assert.equal(restored.verdict?.won, false);
    assert.equal(restored.totalIn, free ? 0 : 3);
    // The failure card's game spends the story's single game.
    assert.equal(restored.left, 17);
    assert.equal(restored.games, 1);
  }
});

await test("旧セーブの短いV・当たりは消化済みの色を繰り返さずに延長、未決着の回転と昇格権も引き継ぐ", () => {
  for (const total of [2, 3, 4, 5] as const)
    for (const v of [true, false]) {
      const old: Hold = {
        ...open(),
        story: "unison",
        total,
        left: 1,
        peak: 5,
        right: { floor: "double", boost: 1 },
        ...(v ? { guaranteed: true } : {}),
      };
      const next = reload(live(old));
      assert.equal(next.hold?.total, 6);
      assert.equal(next.hold.left, 7 - total);
      assert.equal(storyLevel(next), total - 1);
      assert.equal(enteringStory(next), undefined);
      assert(start(next, "miss"));
      assert.equal(storyLevel(next), total);
      assert.equal(next.spin?.rush?.hold?.right?.boost, 1);
      assert(stop(next, 0));
      // The legacy player saved one turn before the old decision.
      const active = live({
        ...old,
        total: 6,
        left: ([6, 5, 4, 3] as const)[total - 2],
      });
      assert(start(active, "miss"));
      assert(stop(active, 1));
      active.hold = { ...old, left: 2 };
      assert(active.spin?.rush?.hold);
      active.spin.rush.hold = old;
      const reloaded = reload(reload(active));
      assert.equal(storyLevel(reloaded), total - 1);
      assert.deepEqual(reloaded.spin?.stopped, [1]);
      assert.equal(reloaded.totalIn, 3);
      finish(reloaded);
      assert.deepEqual(reloaded.hold, { ...old, total: 6, left: 7 - total });
    }
});

await test("旧版で判定操作済みのスピンは飛び級も再抽選もなく精算。最初の未決着レバーは延長", () => {
  for (const total of [2, 3, 4, 5] as const) {
    const s = live({
      ...open(),
      total: 6,
      left: 1,
      peak: 5,
      right: { floor: "bonus" },
    });
    assert(start(s, "bell"));
    assert(stop(s, 2));
    assert(s.hold);
    s.hold.total = total;
    const previous = structuredClone(s.spin);
    const t = reload(reload(s));
    assert.deepEqual(t.spin, previous);
    assert.equal(t.hold?.left, 1);
    assert.equal(storyLevel(t), total - 1);
    finish(t);
    assert.equal(t.verdict?.kind, "judge");
    assert.equal(t.totalIn, 3);
    assert.equal(t.totalOut, 15);
    assert.equal(t.games, 1);
  }
  const s = live(open());
  assert(start(s, "strong"));
  assert(stop(s, 2));
  s.hold = open();
  assert(s.spin?.rush?.hold);
  s.spin.rush.hold = { ...open(), left: 1, right: { floor: "bonus" } };
  const t = reload(reload(s));
  assert.equal(t.hold?.total, 6);
  assert.equal(storyLevel(t), 1);
  finish(t);
  assert.equal(t.hold?.left, 5);
  assert.equal(t.hold?.right?.floor, "bonus");
  assert.equal(t.games, 1);
});

await test("虹の先出しや、未確定の延長だけを書き込んだ保存は復元しない", () => {
  const h = open();
  assert.throws(() => reload(live({ ...h, total: 6, left: 6 })));
  assert.throws(() => reload(live({ ...h, total: 6, peak: 5 })));
  const s = live(h);
  assert(start(s, "strong"));
  assert(s.spin?.rush?.hold);
  delete s.spin.rush.hold.right;
  assert.throws(() => reload(s));
});
