import assert from "node:assert/strict";
import test from "node:test";
import { initial, maxBet, start, stop } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { playLine } from "../src/play-lines.ts";
import {
  beforeSettlement,
  displayedScene,
  holdScene,
} from "../src/scene-view.ts";
import { screenPlace } from "../src/story.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { snapshot } from "./support.ts";

function reload(s: GameState) {
  return readTransfer(writeTransfer(snapshot(s))).s;
}
function finish(s: GameState) {
  assert(stop(s, 2));
  assert(stop(s, 0));
  const before = beforeSettlement(s);
  assert(stop(s, 1));
  holdScene(s, before);
}

await test("夜の公園は第2停止まで行き先を明かさず、練習に進む時だけ第3停止で誘う。BET・再読込でも維持", () => {
  const phrases = new Set<string>();
  const calls = new Set<string>();
  for (const tone of ["normal", "red", "special"] as const) {
    for (let n = 0; n < 8; n++) {
      const lines = [];
      const closings = [];
      for (const destination of ["normal", "practice", "cz", "high"] as const) {
        const s = initial();
        assert(
          start(s, "park", () => (n + 0.5) / 8, {
            gate: 101,
            left: 1,
            destination,
            tone,
          }),
        );
        const speech = playLine(s);
        assert.equal(speech.strong, tone !== "normal");
        assert.equal(speech.park, tone);
        assert.equal(speech.speaker === "MN", tone === "special");
        assert.doesNotMatch(
          speech.text,
          /[0-9]|当選|成功|練習|レア|高確|セッション|残り|確定/,
        );
        phrases.add(speech.text);
        assert(stop(s, 2));
        const pickup = playLine(s);
        assert.deepEqual(playLine(reload(s)), pickup);
        assert(stop(s, 0));
        const reply = playLine(s);
        assert.deepEqual(playLine(reload(s)), reply);
        for (const beat of [pickup, reply]) {
          assert.equal(beat.park, tone);
          assert.equal(beat.strong, tone !== "normal");
          assert.equal(beat.speaker === "MN", tone === "special");
          assert.doesNotMatch(
            beat.text,
            /[0-9]|当選|成功|練習|レア|高確|セッション|残り|確定/,
          );
        }
        if (tone === "normal") assert.deepEqual(reply, speech);
        else assert.notEqual(reply.text, speech.text);
        if (tone === "red") assert.notEqual(reply.speaker, speech.speaker);
        lines.push([speech, pickup, reply]);
        const before = beforeSettlement(s);
        assert(stop(s, 1));
        holdScene(s, before);
        const closing = playLine(displayedScene(s));
        if (destination === "normal") assert.deepEqual(closing, reply);
        else {
          // The one who listened answers, without telling the destination.
          calls.add(closing.text);
          closings.push(closing);
          assert.match(closing.text, /練習/);
          assert(closing.text.length <= 17, closing.text);
          assert.equal(closing.speaker, reply.speaker === "M" ? "N" : "M");
          assert.equal(closing.strong, true);
          assert.equal(closing.park, undefined);
        }
        assert(maxBet(s));
        const restored = reload(s);
        assert.equal(screenPlace(displayedScene(restored)), "night-park");
        assert.deepEqual(playLine(displayedScene(restored)), closing);
        assert(start(restored, "miss", () => 0.99));
        assert.notEqual(screenPlace(restored), "night-park");
      }
      for (const line of lines) assert.deepEqual(line, lines[0]);
      for (const line of closings) assert.deepEqual(line, closings[0]);
    }
  }
  assert.equal(phrases.size, 18);
  // Every exchange has its own way on. The big shout keeps a common one.
  assert.equal(calls.size, 17);
});

await test("通常会話は初回と終盤の間に休みを入れる。無言のゲームは通常の掛け合いに戻さない", () => {
  const s = initial();
  assert(
    start(s, "park", () => 0.99, {
      gate: 251,
      left: 16,
      destination: "normal",
      tone: "normal",
    }),
  );
  let spoken = 0;
  for (let g = 1; g <= 16; g++) {
    if (g > 1) assert(start(s, "miss", () => 0.99));
    const p = s.spin?.park;
    assert(p);
    const line = playLine(s);
    if (line.text) spoken++;
    assert.equal(!!line.text, !p.gap);
    if (p.gap) assert.equal(line.park, undefined);
    if (g === 1 || g >= 15) assert.equal(line.park, "normal");
    assert.deepEqual(playLine(reload(s)), line);
    finish(s);
    assert.deepEqual(playLine(displayedScene(s)), line);
  }
  assert(spoken >= 6 && spoken <= 10);
});
