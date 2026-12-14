import test from "node:test";
import assert from "node:assert/strict";
import type { GameState, Flag } from "../src/engine/types.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { tapNote } from "../src/engine/attack.ts";
import { gainFor, pointDraw } from "../src/engine/gifts.ts";
import { snapshot, malformed } from "./support.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { storyBeat, playLine } from "../src/play-lines.ts";

function save(s: GameState) {
  return readTransfer(writeTransfer(snapshot(s))).s;
}
function play(s: GameState, flag: Flag, r = 0.5) {
  assert(start(s, flag, () => r));
  for (const i of s.spin!.nav ?? [0, 1, 2]) stop(s, i);
  while (s.attack) tapNote(s);
}

await test("通常・加速・超加速のポイントを1,000等分して検算", () => {
  const values = [0, 5, 10, 20, 30, 50, 100, 150, 200, 300];
  for (const [role, expected] of [
    [
      "bell",
      [
        [0, 1000],
        [0, 703, 297],
        [0, 0, 0, 617, 383],
      ],
    ],
    [
      "replay",
      [
        [0, 0, 1000],
        [0, 0, 0, 773, 137, 63, 0, 0, 23, 4],
        [0, 0, 0, 0, 0, 715, 160, 0, 105, 20],
      ],
    ],
    [
      "chance",
      [
        [0, 0, 0, 0, 0, 445, 445, 0, 90, 20],
        [0, 0, 0, 773, 137, 63, 0, 0, 23, 4],
        [0, 0, 0, 0, 0, 715, 160, 0, 105, 20],
      ],
    ],
    [
      "cherry",
      [
        [0, 0, 0, 0, 793, 168, 35, 0, 4],
        [0, 0, 0, 0, 0, 945, 47, 0, 8],
        [0, 0, 0, 0, 0, 0, 965, 0, 35],
      ],
    ],
    [
      "melon",
      [
        [0, 0, 0, 0, 793, 168, 35, 0, 4],
        [0, 0, 0, 0, 0, 945, 47, 0, 8],
        [0, 0, 0, 0, 0, 0, 965, 0, 35],
      ],
    ],
    [
      "strong",
      [
        [0, 0, 0, 0, 0, 0, 922, 0, 39, 39],
        [0, 0, 0, 0, 0, 0, 0, 882, 59, 59],
        [0, 0, 0, 0, 0, 0, 0, 0, 781, 219],
      ],
    ],
    ["miss", [[1000], [1000], [1000]]],
  ] as const) {
    for (const speed of [0, 1, 2] as const) {
      const bins = values.map(() => 0);
      for (let i = 0; i < 1000; i++)
        bins[values.indexOf(gainFor(role, speed, () => (i + 0.5) / 1000))]++;
      assert.deepEqual(
        bins,
        values.map((_, j) => expected[speed][j] ?? 0),
      );
    }
  }
});

await test("白ギフトは33%、赤は必ず当選。上位では専用特典の抽選もある", () => {
  const s = initial();
  for (const [from, prizeCount, color] of [
    [95, 33, "white"],
    [295, 100, "red"],
  ] as const) {
    s.points = from;
    const rolls = Array.from(
      { length: 100 },
      (_, i) => pointDraw(s, "bell", () => (i + 0.5) / 100).gifts[0],
    );
    assert(rolls.every((box) => box.tone === color));
    assert.equal(rolls.filter((box) => box.reward !== null).length, prizeCount);
  }
  s.upper = true;
  const rolls = Array.from({ length: 1000 }, (_, i) => {
    const sequence = [0.0799, (i + 0.5) / 1000];
    return pointDraw(s, "bell", () => sequence.shift()!).gifts[0];
  });
  assert(rolls.every((box) => box.tone === "special"));
  assert.equal(rolls.filter((box) => box.reward === "max").length, 897);
});

await test("レバーで保存した複数ギフトはボーナス終了時に開封し、次のレバーで結果表示だけを消す", () => {
  const s = initial();
  play(s, "double");
  s.points = 50;
  s.left = 16;
  const rolls = [0.99, 0.9, 0.1, 0.6, 0, 0.6, 0, 0.3, 0.1];
  assert(start(s, "strong", () => rolls.shift()!));
  assert.equal(s.spin?.points?.gain, 300);
  assert.equal(s.spin?.points?.gifts.length, 3);
  stop(s, 0);
  const t = save(s);
  assert.deepEqual(t.spin?.points, s.spin?.points);
  stop(t, 1);
  stop(t, 2);
  assert.equal(t.points, 350);
  assert.deepEqual(
    t.boxes.map((b) => b.tone),
    ["white", "white", "red"],
  );
  assert.deepEqual(t.skills, [0, 0, 0, 0]);
  assert(!t.doubleNext);
  const u = save(t);
  play(u, "bell");
  assert.equal(u.mode, "rush");
  assert.equal(u.left, 50);
  assert.equal(u.skills[0], 1);
  assert(u.doubleNext);
  assert.deepEqual(save(u).boxes, u.boxes);
  play(u, "miss");
  assert.deepEqual(u.boxes, []);
  assert.equal(u.skills[0], 1);
  assert(u.doubleNext);
});

await test("プロローグのスキルと赤ギフトは復帰した初回・前半STの1G目から対象役を必ず発展させる", () => {
  for (const [event, phase] of [
    ["at", "intro"],
    ["double", "main"],
  ] as const)
    for (const [role, part, pick, draw] of [
      ["replay", 0, 0.01, 0.1],
      ["chance", 3, 0.99, 0.035],
    ] as const)
      for (const lv of [1, 2]) {
        const s = initial();
        play(s, event);
        const opening = event === "at";
        s.left = opening ? 1 : 15;
        if (!opening) s.points = 295;
        const rolls = [0.5, pick, lv === 2 ? 0.01 : 0.99];
        if (!opening) rolls.unshift(0); // Correctly collect the last bell.
        assert(
          start(s, opening ? "strong" : "bell", () => rolls.shift() ?? 0.99),
        );
        const spin = s.spin!;
        const reward = opening
          ? spin.openingSkill
          : spin.points?.gifts[0]?.reward;
        assert.deepEqual(reward, { kind: "lamp", part, level: lv });
        for (const i of spin.nav ?? [0, 1, 2]) assert(stop(s, i));
        const restored = save(s);
        assert.equal(restored.phase, phase);
        assert.equal(restored.skills[part], lv);
        const rng = [draw, 1 - Number.EPSILON];
        assert(start(restored, "", () => rng.shift() ?? 0.98));
        assert.equal(restored.spin?.role, role);
        assert(!restored.spin?.forced);
        for (const i of [0, 1, 2]) assert(stop(restored, i));
        const hold = restored.hold;
        assert(hold?.story);
        assert.equal(hold.part, part);
        assert.equal(!!hold.guaranteed, lv === 2);
        assert.equal(!!hold.right, lv === 2);
        assert.equal(restored.left, opening ? 20 : 50);
      }
});

await test("赤は全G加速、青・エピソードは5G。加速中のレア役でも超加速を抽選", () => {
  for (const type of [
    "bonus",
    "double",
    "blue",
    "episode",
    "premium",
  ] as const) {
    const s = initial();
    play(s, type);
    const accel = type === "double" ? 0 : type === "premium" ? 2 : 1;
    for (let i = 0; i < 5; i++) {
      assert.equal(s.accel, accel);
      play(s, "miss");
    }
    assert.equal(s.accel, type === "bonus" ? 1 : 0);
    play(s, "chance", 0);
    assert.equal(s.accel, type === "bonus" ? 2 : 1);
    assert.equal(s.accelLeft, 3);
    const t = save(s);
    for (let i = 0; i < 3; i++) play(t, "miss");
    assert.equal(t.accel, type === "bonus" ? 1 : 0);
  }
});

await test("満タンなら前半の残数消化後、後半なら払い出し完了で上位CZ・上位再セットへ", () => {
  for (const phase of ["main", "st"] as const) {
    for (const upper of [false, true]) {
      const s = initial();
      play(s, "bonus");
      s.phase = phase;
      s.left = 15;
      s.resume = 2;
      s.points = 995;
      s.upper = upper;
      play(s, "bell");
      assert.equal(s.boxes[0].reward, "max");
      if (phase === "main") {
        assert.equal(s.points, 1000);
        assert.equal(s.left, 2);
        play(s, "miss");
        assert.equal(s.left, 1);
        play(s, "miss");
      }
      assert.equal(s.mode, upper ? "rush" : "extra");
      assert.equal(s.left, upper ? 50 : 10);
      assert.equal(s.points, 0);
      assert.equal(s.upper, upper);
    }
  }
});

await test("プロローグBONUSで得た上位CZ成功の権利を初回20G終了で失わない", () => {
  const s = initial();
  play(s, "at");
  play(s, "middleCherry");
  assert(s.upperTicket);
  for (let i = 0; i < 7; i++) play(s, "bell");
  assert.equal(s.phase, "intro");
  for (let i = 0; i < 20; i++) play(s, "miss");
  assert.equal(s.mode, "rush");
  assert(s.upper);
  assert.equal(s.left, 50);
  assert.equal(s.extra, 1);
});
await test("ナビミスでも獲得pt、ギフト、払い出し完了までの枚数は同じ", () => {
  const s = initial();
  play(s, "episode");
  s.points = 95;
  s.left = 15;
  assert(start(s, "bell", () => 0.12));
  const t = save(s);
  const [a, b, c] = s.spin!.nav!;
  for (const i of [a, b, c]) stop(s, i);
  for (const i of [b, a, c]) stop(t, i);
  assert.equal(s.pay, 15);
  assert.equal(t.pay, 0);
  assert.equal(s.mode, "rush");
  for (const key of [
    "boxes",
    "points",
    "skills",
    "doubleNext",
    "mode",
    "left",
  ] as const)
    assert.deepEqual(t[key], s[key]);
});

await test("ランプ・ギフト情報がない旧セーブと確定中の旧ギフトを追加抽選なく復元", () => {
  const s = initial();
  play(s, "bonus");
  assert(start(s, "bell", () => 0.9));
  const { boxes, accel, accelLeft, ...old } = s;
  assert.deepEqual(boxes, []);
  assert.equal(accel, 1);
  assert.equal(accelLeft, 0);
  const t = readTransfer(
    malformed({
      s: { ...old, spin: { ...s.spin, points: { gain: 10, gifts: [0, 4] } } },
    }),
  ).s;
  assert.equal(t.accel, 1);
  assert.deepEqual(t.boxes, []);
  assert.deepEqual(
    t.spin!.points?.gifts.map((b) => b.reward),
    [{ kind: "lamp", part: 0, level: 1 }, { kind: "double" }],
  );
  for (const patch of [
    { accel: 3 },
    { accelLeft: 6 },
    { boxes: [{ tone: "red", reward: null }] },
    { boxes: [{ tone: "white", reward: { kind: "lamp", part: 5, level: 1 } }] },
    { spin: { ...s.spin, openingSkill: { kind: "lamp", part: 0, level: -1 } } },
    { spin: { ...s.spin, points: { gain: 150, gifts: [-1] } } },
    { spin: { ...s.spin, points: { gain: 1, gifts: [] } } },
  ])
    assert.throws(() => readTransfer(malformed({ s: { ...s, ...patch } })));
});

await test("AT・ボーナスの無関係な役は静かにし、字幕に役名を出さない", () => {
  for (const type of ["at", "bonus", "double"] as const) {
    for (const role of [
      "miss",
      "replay",
      "bell",
      "cherry",
      "strong",
    ] as const) {
      const s = initial();
      play(s, type);
      assert(start(s, role, () => 0.9));
      const expectScene =
        role === "cherry" ||
        role === "strong" ||
        (type === "bonus" && role === "replay");
      assert.equal(Boolean(storyBeat(s)), expectScene);
      assert.doesNotMatch(
        playLine(s).text,
        /リプレイ|スイカ|チェリー|セッション目|ベル/,
      );
      for (const i of s.spin!.nav ?? [0, 1, 2]) stop(s, i);
      assert.doesNotMatch(
        s.message,
        /リプレイ|スイカ|チェリー|セッション目|ベル/,
      );
    }
  }
});
