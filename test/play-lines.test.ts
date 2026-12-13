import test from "node:test";
import assert from "node:assert/strict";
import type { GameState, Role } from "../src/engine/types.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { playLine, storyBeat } from "../src/play-lines.ts";
import { screenPlace } from "../src/story.ts";

function draw(state: Partial<GameState>, role: Role, roll = 0.975) {
  const s = { ...initial(), ...state };
  assert(start(s, role, () => roll));
  return s;
}
const roles = [
  "replay",
  "bell",
  "cherry",
  "melon",
  "chance",
  "strong",
] as const;
await test("通常のベル・リプレイは静かにし、レア役は出番の会話。非公開の高確は明かさない", () => {
  for (const state of [{}, { boost: 12, secret: true }, { stamps: 3 }]) {
    for (const role of roles) {
      const s = draw(state, role);
      assert.equal(storyBeat(s), undefined);
      const promised = !s.secret && role !== "replay" && role !== "bell";
      assert.equal(playLine(s).text, promised ? "もうすぐ出番かな？" : "");
    }
  }
  assert.equal(storyBeat(draw({ boost: 10 }, "replay")), undefined);
  assert.equal(storyBeat(draw({ boost: 10 }, "melon")), "backstage");
});
await test("出番の4つの会話は当落を先に知らせず、2Gと見送りを停止後も保持する", () => {
  const pairs = new Set<string>();
  for (let games = 0; games < 4; games++) {
    const outcomes: string[][] = [];
    for (const roll of [0.98, 0.24]) {
      const s = draw({ games, since: 50 }, "miss", roll);
      const lines = [];
      let speaker = "";
      for (let n = 0; n < 3; n++) {
        if (n) assert(start(s, "miss", () => 0.98));
        if (n === 2 && roll < 0.5) {
          assert.equal(screenPlace(s), "green-room");
          assert.equal(playLine(s).text, "");
          break;
        }
        const spoken = playLine(s);
        assert(spoken.speaker);
        assert.notEqual(spoken.speaker, speaker);
        assert.doesNotMatch(
          spoken.text,
          /高確|セッション目|チェリー|スイカ|リプレイ|ベル|当選/,
        );
        assert.equal(playLine({ ...s, subtitles: "off" }).text, "");
        speaker = spoken.speaker;
        lines.push(spoken.text);
        for (const i of [1, 0, 2]) {
          assert(stop(s, i));
          assert.deepEqual(playLine(structuredClone(s)), spoken);
          assert.equal(screenPlace(s), "duo");
        }
      }
      outcomes.push(lines);
    }
    assert.equal(outcomes[0].length, 3);
    assert.deepEqual(outcomes[0].slice(0, 2), outcomes[1]);
    pairs.add(outcomes[1].join("/"));
  }
  assert.equal(pairs.size, 4);
});
await test("通常時の区切りをまたいで出番を待つ間は同じ場所で会話する", () => {
  const s = draw({ since: 9 }, "cherry");
  for (let n = 0; n < 3; n++) {
    if (n) assert(start(s, "miss", () => 0.98));
    assert.equal(screenPlace(s), "night");
    for (const i of [0, 1, 2]) assert(stop(s, i));
    assert.equal(screenPlace(s), "night");
  }
  assert(start(s, "miss", () => 0.98));
  assert.equal(screenPlace(s), "arcade");
});
await test("CZごとに有効な役で掛け合い。成功後・共通ベルは静かにする", () => {
  const cz = { mode: "cz", left: 5 } as const;
  const extra = { mode: "extra", left: 8 } as const;
  const common = draw(cz, "bell");
  common.spin!.common = true;
  assert.equal(storyBeat(common), undefined);
  for (const role of roles) {
    assert.equal(!!storyBeat(draw(cz, role)), role !== "replay");
    assert.equal(!!storyBeat(draw({ ...cz, high: true }, role)), true);
    assert.equal(!!storyBeat(draw(extra, role)), role !== "bell");
    for (const round of [cz, extra]) {
      assert.equal(
        storyBeat(draw({ ...round, passed: true }, role)),
        undefined,
      );
    }
  }
});
await test("和楽器セッションは先に入った奏者から応答へ。各自の楽器を取り違えない", () => {
  for (const actor of ["M", "N"] as const) {
    const s = draw({ mode: "extra", left: 6 }, "replay");
    assert(s.spin);
    s.spin.session = { actor, reveal: "none" };
    const first = playLine(s);
    assert.equal(first.speaker, actor);
    assert.match(first.text, actor === "M" ? /太鼓/ : /三味線/);
    stop(s, 0);
    stop(s, 1);
    const reply = playLine(s);
    assert.equal(reply.speaker, actor === "M" ? "N" : "M");
    assert.match(reply.text, actor === "M" ? /三味線/ : /太鼓/);
    assert.deepEqual(playLine(structuredClone(s)), reply);
    assert.doesNotMatch(
      first.text + reply.text,
      /ギター|リプレイ|ドラム|フリーズ/,
    );
  }
});
await test("STのスキルに応じて会話し、物語中は役別の会話を重ねない", () => {
  const rush = { mode: "rush", phase: "main", left: 50 } as const;
  assert.equal(storyBeat(draw(rush, "replay")), undefined);
  assert.equal(storyBeat(draw(rush, "bell")), undefined);
  assert.equal(
    storyBeat(draw({ ...rush, skills: [1, 0, 0, 0] }, "replay")),
    "rush",
  );
  const hold = {
    left: 2,
    total: 2,
    story: "count",
    prize: "",
    part: 1,
  } as const;
  for (const [phase, first, final] of [
    ["intro", "停電？　音が消えた！", "いち、に、さん…！"],
    ["main", "真っ暗！　音まで消えた！", "そっと聴いてて…カッ！"],
    ["st", "停電でも、手拍子が！", "カン、カン！　合わせて！"],
  ] as const) {
    const call = draw({ ...rush, phase, hold }, "replay");
    assert.equal(storyBeat(call), undefined);
    assert.equal(playLine(call).text, first);
    const last = draw({ ...rush, phase, hold: { ...hold, left: 1 } }, "melon");
    assert.equal(storyBeat(last), undefined);
    assert.equal(playLine(last).text, final);
  }
});
await test("ボーナスとDUAL DRIVEの押し順は字幕の有無にかかわらず会話を出さない", () => {
  for (const subtitles of ["on", "off"] as const) {
    for (const flag of ["at", "bonus", "legend"] as const) {
      const s = initial();
      s.subtitles = subtitles;
      assert(start(s, flag, () => 0.98));
      for (const i of [0, 1, 2]) assert(stop(s, i));
      assert(start(s, "bell", () => 0.95));
      assert(s.spin?.nav);
      for (const i of s.spin.nav) {
        assert.equal(storyBeat(s), undefined);
        assert.equal(playLine(s).text, "");
        assert.equal(playLine(s).speaker, "");
        stop(s, i);
      }
    }
  }
});
await test("DUAL DRIVEはリプレイやレア役、専用ボーナスは上乗せ時だけ", () => {
  const bonus = { mode: "bonus", bonusType: "legend", left: 100 } as const;
  for (const role of roles) {
    assert.equal(
      !!storyBeat(draw({ mode: "legend", left: 6 }, role)),
      role !== "bell",
    );
    const s = draw(bonus, role);
    assert.equal(!!storyBeat(s), Boolean(s.spin?.value));
  }
});
await test("会話はレバーと第2停止で交代し、第3停止で終わる。抽選を変えない", () => {
  const s = draw({ mode: "cz", left: 5 }, "cherry");
  const old = structuredClone(s);
  const a = playLine(s);
  assert(a.speaker);
  assert.deepEqual(old, s);
  stop(s, 2);
  assert.deepEqual(playLine(s), a);
  stop(s, 1);
  const b = playLine(s);
  assert.notEqual(a.text, b.text);
  assert.notEqual(a.speaker, b.speaker);
  assert.deepEqual(playLine(structuredClone(s)), b);
  s.subtitles = "off";
  assert.equal(playLine(s).text, "");
  s.subtitles = "on";
  stop(s, 0);
  assert.equal(playLine(s).text, "");
});
