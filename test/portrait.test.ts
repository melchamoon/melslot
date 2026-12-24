import assert from "node:assert/strict";
import test from "node:test";
import { initial, start, stop } from "../src/engine/game.ts";
import { type GameState } from "../src/engine/types.ts";
import { captions } from "../src/dialogue.ts";
import { expressionFor, fallbackFace, sheetFace } from "../src/expression.ts";
import { playLine } from "../src/play-lines.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { fixTalkDraw, snapshot } from "./support.ts";

function capture(s: GameState) {
  const state = structuredClone(s);
  const line = playLine(s);
  const face = line.mood ?? expressionFor(line.text);
  assert.deepEqual(s, state);
  assert.deepEqual(playLine(readTransfer(writeTransfer(snapshot(s))).s), line);
  assert.doesNotMatch(
    line.text,
    /高確|当選|残り|\d+枚|練習確定|レア役|チェリー|スイカ|セッション目|リプレイ|ベル/,
  );
  return { ...line, face };
}

await test("停電や物音には緊張、合図に決意、達成に笑顔。映画も会話も言葉だけで選ぶ", () => {
  for (const [mood, ...lines] of [
    [
      "surprise",
      "停電？　音が消えた！",
      "えっ、落とした？",
      "今の音、聞こえた？",
    ],
    [
      "focus",
      "いち、に、さん…！",
      "ここで一度、止める。",
      "最後の一音、二人で！",
      captions.curtain[2],
    ],
    ["joy", "ぴったり重なった！", "今なら、ふたりでつながる！"],
    ["talk", "虫の声、いいリズムだね。", "スティック、何本あるの？"],
  ])
    for (const line of lines) assert.equal(expressionFor(line), mood, line);
});

await test("二人の12表情を一枚絵の正しい位置から切り出し、代替画像もそれぞれ別の顔を使う", () => {
  for (const who of ["M", "N"] as const) {
    const stills = new Set<string>();
    for (const [i, mood] of (
      [
        "talk",
        "focus",
        "surprise",
        "joy",
        "shy",
        "doubt",
        "panic",
        "smug",
        "sigh",
        "sly",
        "sad",
        "laugh",
      ] as const
    ).entries()) {
      const { width, left, top, art } = sheetFace(who, mood);
      assert.equal(art, who === "M" ? "faces-m" : "faces-n");
      // Four columns and three rows of square cells.
      const cell = width / 4;
      assert.equal(cell, 123);
      assert.equal((50 - left) / cell, (i % 4) + 0.5);
      assert.equal((50 - top) / cell, Math.floor(i / 4) + 0.5);
      const old = fallbackFace(who, mood);
      stills.add(old.art);
      assert(old.left < 0 && old.top < 0);
      assert(
        old.left + old.width > 100 && old.top + (old.width * 9) / 16 > 100,
      );
    }
    assert.equal(stills.size, 4);
  }
});

await test("特訓場前の12組で最初の2Gは当落が異なっても各停止の表情も話者も同一", () => {
  const scripts = new Set<string>();
  const shifts = new Set<number>();
  for (let n = 0; n < 12; n++) {
    const sequences = [];
    for (const draw of [0.98, 0.24]) {
      // On a holiday only the half without pictures is told.
      const daily = { place: "night", remaining: 40, pending: false } as const;
      const s = { ...initial(daily), games: 120 + n, since: 50 };
      const pick = fixTalkDraw((n + 0.5) / 12);
      const sequence = [];
      for (let g = 0; g < 2; g++) {
        assert(start(s, "miss", () => (g === 0 ? draw : 0.98)));
        const lead = capture(s);
        const lines = [lead];
        for (const [step, key] of [2, 0, 1].entries()) {
          assert(stop(s, key));
          const frame = capture(s);
          assert.equal(frame.speaker, lead.speaker);
          if (frame.text !== lines.at(-1)?.text) shifts.add(step + 1);
          lines.push(frame);
        }
        assert.deepEqual(lines[2], lines[3]);
        sequence.push(lines);
      }
      sequences.push(sequence);
      scripts.add(
        sequence
          .flat()
          .map((word) => word.text)
          .join("/"),
      );
      assert.notEqual(sequence[0][0].speaker, sequence[1][0].speaker);
      assert(start(s, "miss", () => 0.98));
      assert.equal(!!capture(s).text, draw > 0.5);
      pick.restore();
    }
    assert.deepEqual(sequences[0], sequences[1]);
  }
  assert.equal(scripts.size, 12);
  assert.deepEqual(
    [...shifts].sort((a, b) => a - b),
    [1, 2],
  );
});

await test("通常・特訓場はベルやリプレイで静かにし、特訓場のレア役には専用の応答を使う", () => {
  const chats = new Set<string>();
  const talks = 16;
  for (let n = 0; n < talks; n++) {
    const pick = fixTalkDraw((n + 0.5) / talks);
    const games = 120 + n;
    for (const role of [
      "common",
      "replay",
      "cherry",
      "melon",
      "chance",
      "strong",
    ] as const) {
      for (const stage of [true, false]) {
        const s = {
          ...initial(),
          games,
          since: games - 60,
          boost: stage ? 12 : 0,
          boostView: stage ? ("stage" as const) : ("" as const),
        };
        assert(start(s, role, () => 0.98));
        const a = capture(s);
        assert(stop(s, 1));
        const b = capture(s);
        assert(stop(s, 0));
        const c = capture(s);
        if (role === "common" || role === "replay") {
          assert.equal(a.text + b.text + c.text, "");
        } else if (stage) {
          assert(a.speaker || b.speaker || c.speaker);
          assert.equal(a.strong, role === "strong");
          chats.add(a.text + b.text + c.text);
        } else assert(a.speaker);
      }
    }
    pick.restore();
  }
  assert.equal(chats.size, talks);
});

await test("楽器と鍵の会話は、嬉しさ・緊張・驚きを言葉に合わせる", () => {
  for (const [text, mood] of [
    ["こっそり鍵借りちゃった。", "joy"],
    ["ふふっ。行く気まんまんだね。", "joy"],
    ["へへ、昨日の夜に考えた！", "joy"],
    ["目が合ったら、でしょ？", "focus"],
    ["せーの、合わせてみよ！", "focus"],
    ["あっ、飛んでった！", "surprise"],
  ])
    assert.equal(expressionFor(text), mood, text);
});

await test("寄り道と誘い、演奏への反応は、言葉に合う表情で話す", () => {
  for (const [text, mood] of [
    ["あと一回！", "focus"],
    ["私が？", "surprise"],
    ["この子、連れて帰りたい！", "joy"],
    ["もうほぼ取れたよ！", "joy"],
    ["部屋に置く場所ある？", "talk"],
    ["好きなとこ座って！", "joy"],
    ["……どこに？", "talk"],
    ["ここのドラム聴いて！", "joy"],
    ["そこだけもう五回目。", "talk"],
    ["あ、この子……", "surprise"],
    ["うちの新入り！", "joy"],
    ["行く！　走ろう！", "joy"],
    ["今のキック、響いたよ！", "joy"],
  ])
    assert.equal(expressionFor(text), mood, text);
});
