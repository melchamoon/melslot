import assert from "node:assert/strict";
import { test } from "node:test";
import { bellRate, commonBellShare } from "../src/engine/draw-role.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { period, stopCount, wrap } from "../src/engine/reels.ts";
import { lotteryRole } from "../src/engine/rules.ts";
import { settings } from "../src/engine/settings.ts";
import type { GameState, Seven } from "../src/engine/types.ts";
import { chooseTalk } from "../src/talk-draw.ts";
import { playLine } from "../src/play-lines.ts";
import { restoreGameState } from "../src/save-state.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { dice, enterBonus, malformed, snapshot } from "./support.ts";

const reload = (s: GameState) => readTransfer(writeTransfer(snapshot(s))).s;
const ready = (patch: Partial<GameState> = {}): GameState => ({
  ...initial(),
  ...patch,
});
// Press the reel while the given symbol is on the middle line.
const pressAt = (s: GameState, i: number, from: number) =>
  stop(s, i, ((wrap(s.positions[i] - from) || stopCount) * period) / stopCount);
// The middle of the red and of the blue seven on the reels that open a bell.
const sevenAt = { 1: { red: 7, blue: 17 }, 2: { red: 8, blue: 16 } } as const;
const other: Record<Seven, Seven> = { red: "blue", blue: "red" };

await test("ベルの成立率はどの状態でも同じで、共通ベルの割合は設定だけで決まる", () => {
  const zones: Partial<GameState>[] = [
    { mode: "normal", since: 5 },
    { mode: "cz", left: 5 },
    { mode: "extra", left: 5 },
    { mode: "rush", phase: "main", left: 40 },
    { mode: "bonus", bonusType: "bonus", left: 100 },
  ];
  for (const zone of zones) {
    const rng = dice(77);
    const games = 20_000;
    let bells = 0;
    for (let n = 0; n < games; n++) {
      const s = ready(structuredClone(zone));
      assert(start(s, "", rng));
      if (s.spin?.role === "bell") bells++;
    }
    const rate = bells / games;
    assert(Math.abs(rate - bellRate) < 0.012, zone.mode + " " + rate);
  }
  for (const setting of settings) {
    const share = commonBellShare(setting);
    assert(share > 0.014 && share < 0.036, String(share));
  }
});

await test("8通りの答えは同じ割合で出て、左から始まるものはない", () => {
  const rng = dice(8);
  const seen = new Map<string, number>();
  for (let n = 0; n < 16_000; n++) {
    const s = enterless();
    assert(start(s, "bell", rng));
    const { order, seven } = s.spin!.answer!;
    assert.notEqual(order[0], 0);
    assert.deepEqual(
      [...order].sort((a, b) => a - b),
      [0, 1, 2],
    );
    const key = order.join("") + seven;
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  assert.equal(seen.size, 8);
  for (const count of seen.values()) assert(Math.abs(count - 2000) < 200);
});
function enterless() {
  return ready({ since: 5 });
}

await test("ナビなしのベルも、狙う7と押し順が合えば15枚。左からは必ず1枚", () => {
  for (let n = 0; n < 8; n++) {
    const base = enterless();
    assert(start(base, "bell", () => (n + 0.5) / 8));
    assert.equal(base.spin!.nav, null);
    const { order, seven } = base.spin!.answer!;
    const first = order[0] === 1 ? 1 : 2;
    for (const aim of [seven, other[seven]]) {
      let s = structuredClone(base);
      assert(pressAt(s, first, sevenAt[first][aim]));
      // The answer survives a reload between two stops.
      s = reload(s);
      for (const i of order.slice(1)) assert(stop(s, i, 300));
      assert.equal(s.pay, aim === seven ? 15 : 1);
      assert.equal(s.lastRole, aim === seven ? "bell" : "miss");
      assert.equal(s.message, "");
    }
    for (let k = 0; k < stopCount; k++) {
      const s = structuredClone(base);
      for (const i of [0, order[0], order[1] || order[2]])
        assert(stop(s, i, ((k + 0.5) * period) / stopCount));
      assert.equal(s.pay, 1);
    }
  }
});

await test("ナビなしの押し順ベルは、抽選ではハズレと同じ扱い", () => {
  assert.equal(lotteryRole({ role: "bell" }), "miss");
  assert.equal(lotteryRole({ role: "bell", common: true }), "bell");
  assert.equal(lotteryRole({ role: "replay" }), "replay");
  for (const roll of [0.05, 0.3, 0.9]) {
    const [miss, bell] = (["miss", "bell"] as const).map((role) => {
      const s = ready({ mode: "cz", left: 1 });
      assert(start(s, role, () => roll));
      return s.spin!.event + JSON.stringify(s.run);
    });
    assert.equal(bell, miss);
  }
});

await test("ナビのないゲームで中・右から止めると、1回につき1ゲームだけ抽選しない", () => {
  for (const [zone, first] of [
    [{ mode: "normal", since: 5 }, 1],
    [{ mode: "normal", since: 5 }, 2],
    [{ mode: "cz", left: 5 }, 1],
    [{ mode: "extra", left: 5 }, 2],
    [{ mode: "rush", phase: "main", left: 40 }, 1],
  ] as const) {
    let s = ready(zone);
    assert(start(s, "miss", () => 0.98));
    assert(stop(s, first));
    assert.equal(s.penalty, 1);
    for (const i of [0, 3 - first]) assert(stop(s, i));
    s = reload(s);
    assert.equal(s.penalty, 1);
    const { mode, left, since, games, daily } = s;
    // The luckiest draw of all wins nothing. The replay is still paid.
    assert(start(s, "", () => 0.02));
    assert.equal(s.spin?.idle, true);
    assert.equal(s.spin.event, "");
    assert.equal(s.spin.rush, null);
    assert.equal(s.penalty, undefined);
    s = reload(s);
    assert.equal(s.spin?.idle, true);
    for (const i of [0, 1, 2]) assert(stop(s, i));
    assert.deepEqual(
      { mode: s.mode, left: s.left, since: s.since, games: s.games },
      { mode, left, since, games: games + 1 },
    );
    assert.deepEqual(s.daily, daily);
    assert.equal(s.verdict, null);
    assert(start(s, "", () => 0.98));
    assert.equal(s.spin?.idle, undefined);
  }
});

await test("夜の公園に入るゲームで抽選しなくても、停止ごとの保存から続けられる", () => {
  let s = initial();
  assert(start(s, "", () => 0.98));
  for (const i of [2, 0, 1]) assert(stop(s, i));
  assert(s.park?.left);
  const { park } = structuredClone(s);
  assert(start(s, "", () => 0.98));
  assert(s.spin?.idle);
  for (const i of [0, 1, 2]) {
    s = reload(s);
    assert(stop(s, i));
  }
  s = reload(s);
  assert.deepEqual(s.park, park);
  assert(start(s, "", () => 0.98));
  assert(s.spin?.park);
});

await test("変則押しは回数だけたまり、告知と必殺ライブチャレンジの間は先送りする", () => {
  const s = ready({ mode: "rush", phase: "main", left: 40, track: "drum" });
  assert(start(s, "cherry", () => 0.98));
  for (const i of [1, 0, 2]) assert(stop(s, i));
  assert(s.hold);
  let expected = 1;
  while (s.hold) {
    assert(start(s, "", () => 0.98));
    assert.equal(s.spin?.idle, undefined);
    for (const i of [2, 0, 1]) assert(stop(s, i));
    assert.equal(s.penalty, ++expected);
  }
  // The card that announces the win is played as usual.
  assert(s.verdict?.won);
  assert(start(s, "", () => 0.98));
  assert.equal(s.spin?.idle, undefined);
  assert.equal(s.penalty, expected);
});

await test("ナビに従うボーナス、LIVE JUDGE、上乗せの間は、中・右から止めても抽選を止めない", () => {
  const bonus = enterBonus(ready(), "bonus");
  assert(start(bonus, "miss", () => 0.98));
  for (const i of [1, 0, 2]) assert(stop(bonus, i));
  assert.equal(bonus.penalty, undefined);
  const blue = enterBonus(ready(), "blue");
  assert(start(blue, "miss", () => 0.98));
  assert(blue.amount);
  for (const i of [2, 0, 1]) assert(stop(blue, i));
  assert.equal(blue.penalty, undefined);
  const guided = ready({ since: 5 });
  assert(start(guided, "redBell", () => 0.98));
  assert.equal(guided.spin?.answer?.seven, "red");
  for (const i of guided.spin.nav!) assert(stop(guided, i));
  assert.equal(guided.pay, 15);
  assert.equal(guided.penalty, undefined);
});

await test("抽選しないゲームは会話を始めず、直前の言葉も消さない", () => {
  const s = ready({ since: 5, penalty: 1 });
  assert(start(s, "", () => 0.98));
  assert(s.spin?.idle);
  chooseTalk(s);
  assert.equal(s.spin.talk, undefined);
  assert.equal(playLine(s).text, "");
});

await test("答えのない押し順ベルの保存は止め直して続け、壊れた答えと回数は拒否する", () => {
  const s = enterBonus(ready(), "bonus");
  assert(start(s, "bell", () => 0.3));
  assert(stop(s, s.spin!.nav![0]));
  const old = structuredClone(s);
  delete old.spin!.answer;
  const loaded = restoreGameState(old);
  assert(loaded.spin?.answer);
  assert.deepEqual(loaded.spin.nav, loaded.spin.answer.order);
  for (const i of loaded.spin.nav)
    if (!loaded.spin.stopped.includes(i)) assert(stop(loaded, i));
  assert.equal(loaded.pay, 15);

  for (const answer of [
    { order: [0, 1, 2], seven: "red" },
    { order: [1, 1, 2], seven: "red" },
    { order: [1, 0, 2], seven: "green" },
  ]) {
    const spin = { ...s.spin, answer };
    assert.throws(() => readTransfer(malformed({ s: { ...s, spin } })));
  }
  assert.throws(() => {
    const plain = ready();
    assert(start(plain, "replay", () => 0.5));
    const spin = { ...plain.spin, answer: s.spin!.answer };
    readTransfer(malformed({ s: { ...plain, spin } }));
  });
  for (const penalty of [-1, 0, 1.5, "1", null])
    assert.equal(
      readTransfer(malformed({ s: { ...ready(), penalty } })).s.penalty,
      undefined,
    );
});
