import test from "node:test";
import assert from "node:assert/strict";
import type { GameState, Flag, JudgeKind } from "../src/engine/types.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { gainFor, pointDraw, previewStLamps } from "../src/engine/gifts.ts";
import { enterBonus, snapshot, malformed } from "./support.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { playLine } from "../src/play-lines.ts";
import { storyBeat } from "../src/talk-pool.ts";

function save(s: GameState) {
  return readTransfer(writeTransfer(snapshot(s))).s;
}
function play(s: GameState, flag: Flag, r = 0.5) {
  assert(start(s, flag, () => r));
  for (const i of s.spin!.nav ?? [0, 1, 2]) stop(s, i);
}
// Enter through LIVE JUDGE. Blue pays only after its amount rounds end.
function bonus(s: GameState, kind: JudgeKind) {
  enterBonus(s, kind);
  if (kind === "blue")
    do play(s, "miss");
    while (s.amount);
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
        [0, 0, 0, 0, 0, 0, 890, 0, 90, 20],
        [0, 0, 0, 0, 0, 0, 0, 875, 105, 20],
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

await test("弱セッション目は加速するほど平均が上がり、同じ抽選値で減らない", () => {
  const totals = [0, 0, 0];
  for (let i = 0; i < 1000; i++) {
    let previous = 0;
    for (const speed of [0, 1, 2] as const) {
      const gain = gainFor("chance", speed, () => (i + 0.5) / 1000);
      assert(gain >= previous);
      totals[speed] += gain;
      previous = gain;
    }
  }
  assert(totals[0] < totals[1] && totals[1] < totals[2]);
});

await test("赤は200ptと600ptで必ず当選、ほかの白は30%。上位では専用特典の抽選もある", () => {
  const s = initial();
  for (const [from, prizeCount, color] of [
    [95, 30, "white"],
    [195, 100, "red"],
    [295, 30, "white"],
    [595, 100, "red"],
    [895, 30, "white"],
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

await test("ギフトのリプレイランプは各レア役の1/3", () => {
  const s = initial();
  s.points = 195;
  // The drum track fixes cherry at Lv.2, so only three lamps can be drawn.
  assert.equal(s.track, "drum");
  const parts = [0, 0, 0, 0];
  for (let i = 0; i < 1000; i++) {
    const rolls = [0.5, (i + 0.5) / 1000, 0.01];
    const reward = pointDraw(s, "bell", () => rolls.shift()!).gifts[0].reward;
    assert(reward && reward !== "max" && reward.kind === "lamp");
    assert.equal(reward.level, 1);
    parts[reward.part]++;
  }
  assert.deepEqual(parts, [143, 0, 428, 429]);
});

await test("レバーで保存した複数ギフトはボーナス終了時に開封し、次のレバーで結果表示だけを消す", () => {
  const s = initial();
  bonus(s, "double");
  s.points = 50;
  s.left = 15;
  const rolls = [0.99, 0.9, 0.6, 0, 0, 0];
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
    ["white", "red", "white"],
  );
  const pending = previewStLamps(t, 3);
  assert.deepEqual(pending.stLamps, [0, 0, 0, 0]);
  assert(!pending.doubleNext);
  const opened = previewStLamps(t, 0);
  assert.deepEqual(t.stLamps, [0, 0, 0, 0]);
  assert(!t.doubleNext);
  const u = save(t);
  play(u, "bell");
  assert.equal(u.mode, "rush");
  // A win from the normal game leaves all of the 50 G.
  assert.equal(u.left, 50);
  assert.deepEqual(opened.stLamps, u.stLamps);
  assert.equal(opened.doubleNext, u.doubleNext);
  assert.equal(u.stLamps[0], 1);
  assert(u.doubleNext);
  assert.deepEqual(save(u).boxes, u.boxes);
  play(u, "miss");
  assert.deepEqual(u.boxes, []);
  assert.equal(u.stLamps[0], 1);
  assert(u.doubleNext);
});

await test("プロローグは確定画面の次のゲームから加速付きでポイントを獲得し、STへ引き継ぐ", () => {
  const s = initial();
  play(s, "at");
  assert.equal(s.bonusType, "opening");
  assert.equal(s.accel, 1);
  // Like every other bonus, the game of the confirmed card awards nothing.
  play(s, "strong");
  assert.equal(s.points, 0);
  assert.deepEqual(s.boxes, []);
  play(s, "strong", 0);
  assert.equal(s.points, 150);
  assert.equal(s.boxes.length, 1);
  assert(!s.doubleNext);
  assert(previewStLamps(s, 0).doubleNext);
  play(s, "chance", 0);
  assert.equal(s.accel, 2);
  const t = save(s);
  for (let i = 0; i < 3; i++) play(t, "miss");
  assert.equal(t.accel, 1);
  const { points } = t;
  t.left = 15;
  play(t, "bell");
  assert.equal(t.mode, "rush");
  assert.equal(t.phase, "intro");
  assert.equal(t.points, points + 5);
  assert.equal(t.accel, 0);
  assert(t.doubleNext);
});

await test("プロローグとボーナスの赤ギフトは復帰した初回・前半STの1G目から対象役を必ず発展させる", () => {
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
        const opening = event === "at";
        if (opening) {
          play(s, event);
          play(s, "miss");
        } else bonus(s, event);
        // The order of the bell, its points when accelerated, then the gift.
        const bell = () => {
          const rolls = [0, ...(opening ? [0.5] : []), 0.5, pick, 0.01];
          assert(start(s, "bell", () => rolls.shift() ?? 0.99));
          const { nav, points } = s.spin!;
          assert.deepEqual(points?.gifts[0]?.reward, {
            kind: "lamp",
            part,
            level: 1,
          });
          for (const i of nav!) assert(stop(s, i));
        };
        s.points = 195;
        s.left = 15;
        if (lv === 2) {
          s.left = 30;
          bell();
          assert.equal(previewStLamps(s, 0).stLamps[part], 1);
          s.points = 595;
        }
        bell();
        const restored = save(s);
        assert.equal(restored.phase, phase);
        assert.equal(restored.stLamps[part], lv);
        if (opening) assert.equal(restored.message, "");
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

await test("赤は全G加速、青は5G。加速中のレア役でも超加速を抽選", () => {
  for (const type of ["bonus", "double", "blue"] as const) {
    const s = initial();
    bonus(s, type);
    const accel = type === "double" ? 0 : 1;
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
      bonus(s, "bonus");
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
      assert.equal(s.left, upper ? 50 : 8);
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
  bonus(s, "bonus");
  s.points = 95;
  s.left = 15;
  assert(start(s, "bell", () => 0.12));
  const t = save(s);
  const [a, b, c] = s.spin!.nav!;
  for (const i of [a, b, c]) stop(s, i);
  for (const i of [b, a, c]) stop(t, i);
  assert.equal(s.pay, 15);
  assert.equal(t.pay, 1);
  assert.equal(s.mode, "rush");
  for (const key of [
    "boxes",
    "points",
    "stLamps",
    "doubleNext",
    "mode",
    "left",
  ] as const)
    assert.deepEqual(t[key], s[key]);
});

await test("不正な加速・ランプ・ギフト情報を含むセーブは復元しない", () => {
  const s = initial();
  bonus(s, "bonus");
  assert(start(s, "bell", () => 0.9));
  for (const patch of [
    { accel: 3 },
    { accelLeft: 6 },
    { boxes: [{ tone: "red", reward: null }] },
    { boxes: [{ tone: "white", reward: { kind: "lamp", part: 5, level: 1 } }] },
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
      if (type === "at") play(s, type);
      else {
        bonus(s, type);
        // The title of the first paying game leaves no room for words.
        play(s, "miss", 0.9);
      }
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
