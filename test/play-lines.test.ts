import test from "node:test";
import assert from "node:assert/strict";
import type { GameState, Role } from "../src/engine/types.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { playLine, storyBeat } from "../src/play-lines.ts";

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
await test("通常時は小役で発光や専用セリフを出さず、非公開の高確も明かさない", () => {
  for (const state of [{}, { boost: 12, secret: true }, { stamps: 3 }]) {
    for (const role of roles) {
      const s = draw(state, role);
      assert.equal(storyBeat(s), undefined);
      assert.equal(playLine(s).text, "");
    }
  }
  assert.equal(storyBeat(draw({ boost: 10 }, "replay")), undefined);
  assert.equal(storyBeat(draw({ boost: 10 }, "melon")), "backstage");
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
await test("ATはスキルやHOLDに対応する", () => {
  const rush = { mode: "rush", phase: "main", left: 50 } as const;
  assert.equal(storyBeat(draw(rush, "replay")), undefined);
  assert.equal(storyBeat(draw(rush, "bell")), undefined);
  assert.equal(
    storyBeat(draw({ ...rush, skills: [1, 0, 0, 0] }, "replay")),
    "rush",
  );
  const hold = { left: 2, prize: "", part: 1 } as const;
  assert.equal(storyBeat(draw({ ...rush, hold }, "replay")), "hold");
  assert.equal(
    storyBeat(draw({ ...rush, hold: { ...hold, left: 1 } }, "melon")),
    "hold",
  );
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
