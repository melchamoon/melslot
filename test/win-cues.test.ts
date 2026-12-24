import assert from "node:assert/strict";
import test from "node:test";
import { initial, start, stop } from "../src/engine/game.ts";
import { period, stopCount } from "../src/engine/reels.ts";
import { stopCue } from "../src/engine/sound-cues.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { beforeSettlement, holdScene } from "../src/scene-view.ts";
import { outgoingCues, winCues } from "../src/win-cues.ts";
import { enterBonus } from "./support.ts";

// Pull one game and collect the third stop exactly as the cabinet does.
function settle(
  s: GameState,
  flag: Flag,
  roll = 0.98,
  elapsed?: number,
  order?: number[],
) {
  delete s.scene;
  assert(start(s, flag, () => roll));
  const spin = s.spin!;
  for (const i of order ?? spin.nav ?? [0, 1, 2]) {
    if (spin.stopped.length < 2) assert(stop(s, i, elapsed));
    else {
      const before = beforeSettlement(s);
      const outgoing = outgoingCues(s);
      assert(stop(s, i, elapsed));
      holdScene(s, before);
      return winCues(s, spin, before, outgoing);
    }
  }
  throw new Error("no third stop");
}

await test("押し順を表示したベルだけ専用音にし、共通ベルと通常時は普通のベルを鳴らす", () => {
  assert.deepEqual(settle(initial(), "common"), [["bell"]]);
  // Without the navigation a bell pays one medal and stays quiet.
  assert.deepEqual(settle(initial(), "bell"), []);
  const s = enterBonus(initial(), "bonus");
  settle(s, "miss");
  assert.deepEqual(settle(s, "bell"), [["orderBell"]]);
  assert.deepEqual(settle(s, "common"), [["bell"]]);
});

await test("押し順ナビを出したベルを取り損ねると、押し順ミスでも目押しミスでも失敗音だけを鳴らす", () => {
  const s = enterBonus(initial(), "bonus");
  settle(s, "miss");
  assert.deepEqual(settle(s, "bell", 0.98, undefined, [0, 1, 2]), [
    ["navMiss"],
  ]);
  assert.equal(s.message, "");
  // The right order, with the first reel stopped at every place of the strip.
  const cues = new Set<string>();
  for (let cell = 0; cell < stopCount; cell++) {
    const aimed = structuredClone(s);
    const elapsed = ((cell + 0.5) * period) / stopCount;
    const [[cue]] = settle(aimed, "bell", 0.98, elapsed);
    assert.equal(cue, aimed.lastRole === "bell" ? "orderBell" : "navMiss");
    assert.equal(aimed.message, "");
    cues.add(cue);
  }
  assert.deepEqual([...cues].sort(), ["navMiss", "orderBell"]);
});

await test("中段チェリーは専用音。STでは入賞しなくてもゲージMAX、ボーナスではMAXの表示音だけ", () => {
  assert.deepEqual(settle(initial(), "middleCherry"), [["middleCherry"]]);
  const pays = new Set<number>();
  for (const elapsed of [0, 250, 500]) {
    const s = initial();
    s.mode = "rush";
    s.phase = "main";
    s.left = 20;
    assert.deepEqual(settle(s, "middleCherry", 0.98, elapsed), [["gaugeMax"]]);
    assert(s.points > 0);
    pays.add(s.pay);
  }
  assert(pays.size > 0);
  const s = enterBonus(initial(), "bonus");
  settle(s, "miss");
  assert.deepEqual(settle(s, "middleCherry"), []);
  // A full gauge has nothing left to roll up.
  assert.deepEqual(settle(s, "middleCherry"), [["middleCherry"]]);
});

await test("12個目のスタンプはリプレイ音に替わり、誘いは入賞音の0.35秒後。強い役は誘いを重ねない", () => {
  for (const [setup, role, expected] of [
    [{ stamps: 10 }, "replay", [["replay"]]],
    [{ stamps: 11 }, "replay", [["stampCard"], ["invitation", 0.35]]],
    [{ since: 823 }, "common", [["bell"], ["invitation", 0.35]]],
    [{ since: 823 }, "miss", [["invitation", undefined]]],
    [{ boost: 14, boostView: "stage" }, "strong", [["strongSession"]]],
  ] as const) {
    const s: GameState = {
      ...initial({ place: "night", remaining: 40, pending: false }),
      since: 22,
      games: 22,
      ceiling: 850,
      ...setup,
    };
    assert.deepEqual(settle(s, role), expected);
  }
});

await test("練習の赤マスは強セッション目より優先し、楽曲の最後だけ問いかけを鳴らす", () => {
  const s = initial();
  settle(s, "practice16");
  assert.deepEqual(settle(s, "excellent"), [["practiceRed"]]);
  assert.deepEqual(settle(s, "common"), [["bell"], ["skillUp"]]);
  const song = initial();
  settle(song, "songDuo");
  assert.deepEqual(settle(song, "miss"), []);
  assert.deepEqual(settle(song, "miss"), []);
  const last = settle(song, "miss");
  assert(song.verdict);
  assert.deepEqual(last, [["question"]]);
});

await test("停止音はセッションとLIVE JUDGEで3段階に重くなり、ほかでは変わらない", () => {
  const stops = (s: GameState) =>
    [0, 1, 2].map((i) => {
      const cue = stopCue(s);
      assert(stop(s, i));
      return cue;
    });
  const normal = initial();
  assert(start(normal, "miss"));
  assert.deepEqual(stops(normal), ["reelStop", "reelStop", "reelStop"]);
  const judge = initial();
  settle(judge, "judge");
  settle(judge, "miss");
  assert(start(judge, "miss"));
  assert.equal(judge.judge?.step, "live");
  assert.deepEqual(stops(judge), ["judgeStop1", "judgeStop2", "judgeStop3"]);
  const session = initial();
  session.mode = "cz";
  session.left = 8;
  assert(start(session, "miss"));
  assert(session.run);
  assert.deepEqual(stops(session), ["czStop1", "czStop2", "czStop3"]);
});
