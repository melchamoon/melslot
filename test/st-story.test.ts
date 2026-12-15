import test from "node:test";
import assert from "node:assert/strict";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import { enteringStory } from "../src/engine/hold-story.ts";
import { finalLeverCue } from "../src/engine/sound-cues.ts";
import type { GameState, Hold, HoldStory } from "../src/engine/types.ts";
import { playLine } from "../src/play-lines.ts";
import {
  beforeSettlement,
  displayedScene,
  holdScene,
} from "../src/scene-view.ts";
import {
  stories,
  storyCue,
  storyFrame,
  storyLine,
  storyTitle,
  storyTurn,
} from "../src/st-story.ts";
import { lastShot, storyZoom } from "../src/st-shot.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { snapshot } from "./support.ts";

const sections = { intro: 20, main: 50, st: 10 } as const;
const reload = (s: GameState) => readTransfer(writeTransfer(snapshot(s))).s;
const miss = () => 0.98;
const levels = [
  [1, 2],
  [2, 3],
  [3, 4],
  [4, 5],
  [5, 6],
] as const;

await test("STの見出しは演目からラスト一音に替わり、金V・結果では空にする", () => {
  for (const story of ["count", "answer", "unison"] as const) {
    const frame = { story, level: 3, guaranteed: true } as const;
    for (const step of [1, 3, 5] as const)
      assert.equal(storyTitle({ ...frame, step }), stories[story].title);
    for (const step of ["final", "suspense"] as const)
      assert.equal(storyTitle({ ...frame, step }), "ラスト一音");
    for (const step of ["v", "win", "miss"] as const)
      assert.equal(storyTitle({ ...frame, step }), "");
  }
});

function script(
  phase: keyof typeof sections,
  story: HoldStory,
  total: NonNullable<Hold["total"]>,
  won: boolean,
) {
  const s = initial();
  s.mode = "rush";
  s.phase = phase;
  s.left = sections[phase];
  s.hold = {
    story,
    total,
    left: total,
    part: -1,
    ...(won ? { right: { floor: "bonus" } } : {}),
  };
  assert.equal(storyTurn(s)?.beat, 0);
  assert.equal(storyLine(s), undefined);
  assert.equal(enteringStory(s), story);
  assert.equal(!!storyCue(s), false);
  assert.equal(storyFrame(s, false), undefined);
  assert(maxBet(s));
  assert.equal(storyFrame(s, false), undefined);
  const lines: string[] = [];
  for (let i = 1; i <= total; i++) {
    assert.equal(enteringStory(s), i === 1 ? story : undefined);
    assert(start(s, "miss", miss));
    if (i === 1) assert.equal(storyFrame(s, true), undefined);
    const beat = storyTurn(s);
    assert.equal(beat?.beat, i);
    assert.equal(beat?.final, i === total);
    const frame = storyFrame(s, false);
    assert.equal(!!storyCue(s), i < total);
    assert.equal(frame?.step, i === total ? "final" : i);
    assert.equal(frame?.level, Math.min(i, total - 1));
    const lead = playLine(s);
    assert(lead.text);
    assert(stop(s, 2));
    assert.deepEqual(playLine(s), lead);
    assert.equal(!!storyCue(s), false);
    assert(stop(s, 0));
    const reply = playLine(s);
    assert(reply.text);
    assert.notEqual(lead.speaker, reply.speaker);
    const resumed = reload(s);
    assert.deepEqual(playLine(resumed), reply);
    assert.equal(!!storyCue(resumed), false);
    assert.deepEqual(storyFrame(resumed, false), frame);
    lines.push(lead.text, reply.text);
    const prior = beforeSettlement(s);
    assert(stop(s, 1));
    holdScene(s, prior);
    assert.equal(!!storyCue(s), false);
    if (i !== total) {
      assert.deepEqual(playLine(s), reply);
      assert.deepEqual(storyFrame(s, false), frame);
      assert.equal(s.left, sections[phase]);
    }
  }
  assert.equal(s.verdict?.story, story);
  assert.equal(s.verdict?.won, won);
  assert.equal(new Set(lines).size, total * 2);
  const pending = reload(s);
  const final = storyFrame(pending, false);
  assert.equal(final?.step, "suspense");
  assert.equal(final?.story, story);
  assert.equal(final?.level, total - 1);
  assert.equal(pending.scene?.phase, phase);
  assert(maxBet(pending));
  const result = { story, step: won ? "win" : "miss", level: 0 };
  assert.deepEqual(storyFrame(pending, false), result);
  assert.deepEqual(storyFrame(reload(pending), false), result);
  assert(start(pending, "miss", miss));
  if (won) assert.deepEqual(storyFrame(pending, true), final);
  delete pending.scene;
  assert.equal(storyFrame(pending, false), undefined);
  assert.equal(!!storyCue(pending), false);
  for (const reel of [1, 0, 2]) {
    assert(stop(pending, reel));
    assert.equal(storyFrame(reload(pending), false), undefined);
  }
  assert(start(pending, "miss", miss));
  assert.equal(storyFrame(pending, false), undefined);
  return lines;
}

for (const phase of ["intro", "main", "st"] as const)
  for (const story of ["count", "answer", "unison"] as const) {
    await test(
      sections[phase] +
        "G ST「" +
        stories[story].title +
        "」は決着まで当落を伏せ、各Gの会話・枠色・次の1Gの結果を復元",
      () => {
        const long = script(phase, story, 5, false);
        for (const total of [2, 3, 4, 5] as const) {
          const lines = script(phase, story, total, true);
          assert.deepEqual(script(phase, story, total, false), lines);
          assert.deepEqual(lines.slice(0, -2), long.slice(0, total * 2 - 2));
          assert.deepEqual(lines.slice(-2), long.slice(-2));
        }
      },
    );
  }
await test("前の結果を出す1Gで強セッション目なら、次のレバーで成功を告知し、新しい物語は始めない", () => {
  for (const phase of ["intro", "main", "st"] as const) {
    const s = initial();
    s.mode = "rush";
    s.phase = phase;
    s.left = sections[phase];
    s.hold = { story: "count", total: 2, left: 1, part: 0 };
    assert(start(s, "miss", miss));
    for (const reel of [0, 1, 2]) assert(stop(s, reel));
    assert(start(s, "strong", miss));
    for (const reel of [0, 1, 2]) assert(stop(s, reel));
    const held = reload(s);
    assert.equal(held.hold, null);
    assert.equal(enteringStory(held), undefined);
    assert.equal(held.verdict?.won, true);
    assert.equal(held.resultNotice?.won, false);
    assert.deepEqual(storyFrame(held, false), {
      story: "count",
      step: "miss",
      level: 0,
    });
    assert(start(held, "miss", miss));
    assert.equal(held.bonusNotice?.kind, "judge");
    assert.equal(held.bonusNotice?.story, "count");
    assert.equal(storyFrame(held, false)?.step, "win");
  }
});

await test("ST最終Gは、演奏終了やアンコールへの移行を失敗画面のゲームまで見せない", () => {
  for (const phase of ["intro", "main", "st"] as const) {
    const s = initial();
    s.mode = "rush";
    s.phase = phase;
    s.left = 1;
    s.hold = { story: "answer", total: 4, left: 1, part: 3 };
    assert(start(s, "miss", miss));
    assert(stop(s, 0));
    assert(stop(s, 1));
    const prior = beforeSettlement(s);
    assert(stop(s, 2));
    holdScene(s, prior);
    const t = reload(s);
    assert.equal(t.phase, phase);
    assert.equal(t.left, 1);
    assert.equal(displayedScene(t).phase, phase);
    assert.equal(storyFrame(t, false)?.level, 3);
    assert.equal(storyFrame(t, false)?.step, "suspense");
    assert(start(t, "miss", miss));
    delete t.scene;
    assert.equal(storyFrame(t, false)?.step, "miss");
    for (const reel of [0, 1, 2]) assert(stop(t, reel));
    assert.equal(t.phase, phase === "main" ? "st" : "");
  }
});

await test("全3区間・3演目で各色を順に1Gずつ点灯。決着のレバーと各停止で寄りと枠を維持する", () => {
  for (const phase of ["intro", "main", "st"] as const)
    for (const story of ["count", "answer", "unison"] as const)
      for (const [peak, total] of levels) {
        const s = initial();
        s.mode = "rush";
        s.phase = phase;
        s.left = sections[phase];
        s.hold = {
          story,
          total,
          left: total,
          part: -1,
          peak,
          ...(peak === 5 ? { right: { floor: "bonus" } } : {}),
        };
        let previous = 0;
        for (let i = 1; i <= total; i++) {
          assert(start(s, "miss", miss));
          const frame = storyFrame(s, false);
          assert(frame);
          assert.equal(frame.step, i === total ? "final" : i);
          assert.equal(
            storyTitle(frame),
            i === total ? "ラスト一音" : stories[story].title,
          );
          assert.equal(frame.level, Math.min(i, peak));
          const zoom = storyZoom(frame);
          const advances = i <= peak;
          assert.equal(!!storyCue(s), advances);
          if (advances) assert(zoom > previous);
          else assert.equal(zoom, previous);
          previous = zoom;
          for (const reel of [2, 0, 1]) {
            const before = beforeSettlement(s);
            assert(stop(s, reel));
            if (reel === 1) holdScene(s, before);
            assert.equal(!!storyCue(s), false);
            const current = storyFrame(s, false);
            assert(current);
            assert.equal(current.level, frame.level);
            assert.equal(storyZoom(current), zoom);
          }
          assert.deepEqual(storyFrame(reload(s), false), storyFrame(s, false));
        }
        assert.equal(s.verdict?.won, peak === 5);
        assert.equal(s.scene?.storyLevel, peak);
        if (peak === 4 && s.scene) {
          s.scene.storyLevel = 5;
          assert.notEqual(storyFrame(reload(s), false)?.level, 5);
        }
      }
});

await test("決着予定のレバーで昇格しても次の1色ずつ点灯。復元後も判定の絵と音を先出ししない", () => {
  for (const story of ["count", "answer", "unison"] as const)
    for (const [peak, total] of levels)
      for (const [onWin, final] of levels) {
        if (onWin <= peak) continue;
        const s: GameState = {
          ...initial(),
          mode: "rush",
          phase: "main",
          left: 42,
          hold: {
            story,
            part: 0,
            left: 1,
            total,
            peak,
            onWin,
            cut: "red",
          },
        };
        const prior = storyFrame(s, false);
        assert.equal(prior?.level, peak);
        for (let i = total; i <= final; i++) {
          assert(start(s, i === total ? "melon" : "miss", () => 0.1));
          const opening = storyFrame(s, false);
          assert(opening);
          assert.equal(opening.step, i === final ? "final" : i);
          assert.equal(opening.level, Math.min(onWin, i));
          assert.equal(!!storyCue(s), i < final);
          assert.equal(finalLeverCue(s), i === final ? "buildUp" : "");
          assert.equal(lastShot(s, false, false), undefined);
          const zoom = storyZoom(opening);
          for (const n of [1, 2, 0]) {
            const view = beforeSettlement(s);
            assert(stop(s, n, 0));
            if (!s.spin) holdScene(s, view);
            const restored = reload(s);
            assert.equal(!!storyCue(restored), false);
            assert.equal(finalLeverCue(restored), "");
            assert.equal(
              lastShot(restored, false, false)?.cut,
              i === final && n === 1 && onWin < 5 ? "red" : undefined,
            );
            const frame = storyFrame(restored, false);
            assert(frame);
            assert.equal(storyZoom(frame), zoom);
            assert.equal(frame.level, opening.level);
            assert.equal(
              frame.step,
              i === final && n === 0 ? "suspense" : opening.step,
            );
          }
        }
        assert.equal(s.verdict?.won, true);
      }
});
