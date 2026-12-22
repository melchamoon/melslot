import assert from "node:assert/strict";
import test from "node:test";
import { shotFor } from "../src/cue-shot.ts";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { playLine } from "../src/play-lines.ts";
import {
  beforeSettlement,
  displayedScene,
  holdScene,
} from "../src/scene-view.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { snapshot } from "./support.ts";

const read = (s: GameState) => readTransfer(writeTransfer(snapshot(s))).s;

function cut(s: GameState) {
  const screen = displayedScene(s);
  const shot = shotFor(playLine(screen), screen.spin?.stopped.length ?? 3);
  return shot ? shot.kind + "/" + shot.beat : "";
}

function beats(s: GameState) {
  const trace: string[] = [];
  function observe() {
    const before = JSON.stringify(s);
    const actual = cut(s);
    assert.equal(JSON.stringify(s), before);
    assert.equal(cut(read(s)), actual);
    if (trace.at(-1) !== actual) trace.push(actual);
  }
  observe();
  assert(stop(s, 2));
  observe();
  assert(stop(s, 0));
  observe();
  const held = beforeSettlement(s);
  assert(stop(s, 1));
  holdScene(s, held);
  observe();
  assert(maxBet(s));
  observe();
  return trace;
}

await test("特訓場前の全12話で、先読みと本表示は発言だけに同期。見送りも当選も同じ", () => {
  const stories: Record<number, string[][]> = {
    3: [["listen/prepare"], ["listen/listen"]],
    5: [["listen/prepare"], ["listen/listen"]],
    6: [["hands/prepare", "hands/offer"], ["hands/reply"]],
    7: [["stick/prepare"], ["stick/prepare", "stick/found"]],
    8: [["glance/prepare"], ["glance/meet"]],
    11: [["glance/prepare"], ["glance/prepare", "glance/meet"]],
  };
  for (let line = 0; line < 12; line++) {
    const expected = stories[line] ?? [[""], [""]];
    for (const roll of [0.48, 0.98]) {
      const s = { ...initial(), since: 50, games: 120 + line };
      for (const phase of expected) {
        assert(start(s, "miss", () => roll));
        assert.deepEqual(beats(s), phase);
        assert.equal(s.boost > 0, roll < 0.5);
      }
      assert(start(s, "miss", () => 0.98));
      assert.equal(cut(s), "");
    }
  }
});

await test("特訓場からの誘いは、どちらの声でもスティックを掲げた絵で次のレバーを待つ", () => {
  for (const speaker of ["M", "N"] as const) {
    const words = { speaker, text: "せーの、合わせてみよ！" };
    assert.deepEqual(shotFor(words, 3), { kind: "count", beat: "raise" });
    assert.equal(
      shotFor({ speaker, text: "よし、練習いこう！" }, 3),
      undefined,
    );
  }
});

await test("公園の全8掛け声、4通りの行き先で特殊会話だけ1停止の合図と2停止の応答に寄る", () => {
  for (const destination of ["normal", "practice", "cz", "high"] as const) {
    for (const tone of ["normal", "red", "special"] as const) {
      for (let line = 0; line < 8; line++) {
        const s = initial();
        assert(
          start(s, "park", () => (line + 0.5) / 8, {
            gate: 101,
            left: 1,
            destination,
            tone,
          }),
        );
        assert.deepEqual(
          beats(s),
          tone === "special"
            ? [
                "park/prepare",
                "park/count",
                "park/reply",
                ...(destination === "normal" ? [] : [""]),
              ]
            : [""],
        );
      }
    }
  }
});

await test("通常の空振り・ベル・リプレイ、無言、別話者、開始前の画面には差し込まない", () => {
  for (const role of ["miss", "bell", "replay"] as const) {
    for (let i = 0; i < 12; i++) {
      const s = { ...initial(), since: 17, games: 120 + i };
      assert(start(s, role, () => 0.98));
      assert.equal(cut(s), "");
      for (const side of [1, 0, 2]) {
        assert(stop(s, side));
        assert.equal(cut(s), "");
      }
    }
  }
  const words = { speaker: "M", text: "あ、髪に挟んでた！" } as const;
  assert.equal(shotFor(words, -1), undefined);
  assert.equal(shotFor({ ...words, speaker: "N" }, 2), undefined);
  assert.equal(shotFor({ ...words, text: "" }, 1), undefined);
  assert.equal(shotFor({ ...words, park: "normal" }, 1), undefined);
});
