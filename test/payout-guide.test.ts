import assert from "node:assert/strict";
import test from "node:test";
import { initial, start, stop } from "../src/engine/game.ts";
import { decideJudge } from "../src/engine/live-judge.ts";
import { period, stopCount, symbolAt, wrap } from "../src/engine/reels.ts";
import { isFlag } from "../src/engine/rules.ts";
import { skyFloor } from "../src/engine/sky.ts";
import { payoutCue } from "../src/engine/sound-cues.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { snapshot } from "./support.ts";
import { payoutCells, payoutExamples } from "../src/payout-examples.ts";

await test("配当表の小役8例は実際の第3停止後と全9マス・払い出しが一致する", () => {
  const entries = payoutExamples.filter((e) => !e.bonus);
  assert.equal(entries.length, 8);
  for (const entry of entries) {
    assert(isFlag(entry.key));
    const s = initial();
    assert(start(s, entry.key, () => 0.98));
    const aims = entry.positions;
    for (const i of s.spin!.answer?.order ?? [0, 1, 2]) {
      const steps = wrap(s.positions[i] - aims[i]);
      assert(stop(s, i, (steps * period) / stopCount));
    }
    assert.equal(s.lastRole, entry.role);
    assert.equal(s.common, entry.key === "common");
    assert.deepEqual(s.positions, entry.positions);
    const cells = payoutCells(entry);
    assert.equal(cells.length, 9);
    for (const [i, cell] of cells.entries())
      assert.equal(
        cell.symbol,
        symbolAt(i % 3, s.positions[i % 3], Math.floor(i / 3) - 1),
      );
    assert.equal(entry.amount, s.replay ? "再遊技" : s.pay + "枚");
  }
});

await test("弱・強セッション目は右のセッション柄を含む小役。逆回転の3個揃いと区別する", () => {
  const examples = payoutExamples.filter(
    ({ key }) => key === "chance" || key === "strong",
  );
  assert.deepEqual(
    examples.map(({ name, amount, hint }) => [name, amount, hint]),
    [
      ["弱セッション目", "1枚", "中段にリプレイ2つとセッション柄"],
      ["強セッション目", "1枚", "上段・下段・斜めにリプレイ2つとセッション柄"],
    ],
  );
  for (const entry of examples)
    assert.equal(
      payoutCells(entry).filter(({ lit, symbol }) => lit && symbol === 7)
        .length,
      1,
    );
});

await test("チェリーと強セッション目は別の出目だけを点灯し、復帰後も1役分だけ集計する", () => {
  for (const [role, line, pay, cue] of [
    ["cherry", "------2--", 2, "cherry"],
    ["strong", "667------", 1, "strongSession"],
  ] as const) {
    const entry = payoutExamples.find((e) => e.key === role)!;
    const cells = payoutCells(entry);
    assert.equal(cells.map((c) => (c.lit ? c.symbol : "-")).join(""), line);
    assert.equal(
      cells.some((c) => c.symbol === 2),
      role === "cherry",
    );
    const s = initial();
    assert(start(s, role, () => 0.98));
    assert(stop(s, 0));
    assert(stop(s, 1));
    const resumed = readTransfer(writeTransfer(snapshot(s))).s;
    const spin = resumed.spin!;
    assert(stop(resumed, 2));
    assert.equal(payoutCue(resumed, spin), cue);
    const saved = readTransfer(writeTransfer(snapshot(resumed))).s;
    assert.deepEqual(saved.positions, entry.positions);
    assert.equal(saved.lastRole, role);
    assert.equal(saved.totalOut, pay);
    assert.equal(saved.coins, 500 - 3 + pay);
    const meter = saved.meters[saved.setting];
    assert.equal(meter.cherry, Number(role === "cherry"));
    assert.equal(meter.strong, Number(role === "strong"));
    assert.equal(meter.paid, pay);
  }
});

await test("7の見本3例は実際の停止位置と同じ。青7の見本は通常・上位で共通", () => {
  const entries = payoutExamples.filter((e) => e.bonus);
  assert.deepEqual(
    entries.map((e) => e.name),
    ["赤7シングル", "赤7ダブル", "青7"],
  );
  for (const entry of entries) {
    for (const upper of entry.role === "blue" ? [false, true] : [false]) {
      const s = initial();
      s.upper = upper;
      s.judge = {
        step: "ready",
        floor: s.upper ? "double" : "bonus",
        setting: 1,
      };
      assert(
        decideJudge(s, () =>
          entry.role === "bonus" ? 0.97 : entry.role === "double" ? 0.4 : 0.01,
        ),
      );
      assert.equal(s.bonusType, entry.role);
      assert.deepEqual(s.positions, entry.positions);
      assert.equal(s.pay, 0);
      assert.equal(s.coins, 500);
      assert.equal(s.games, 0);
      assert.equal(
        entry.amount,
        entry.role === "blue" ? skyFloor + "枚＋" : s.left + "枚",
      );
      const lit = payoutCells(entry).filter((cell) => cell.lit);
      assert.equal(lit.length, entry.role === "double" ? 5 : 3);
      assert(
        lit.every((cell) => cell.symbol === (entry.role === "blue" ? 3 : 0)),
      );
    }
  }
});

await test("見本の左下にスイカが見えるのは中段チェリーのみ。余分な入賞ラインや7リーチがない", () => {
  const lines = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 4, 8],
    [6, 4, 2],
  ];
  for (const entry of payoutExamples) {
    const cells = payoutCells(entry);
    const left = [0, 3, 6].map((i) => cells[i].symbol);
    assert.deepEqual(
      left.flatMap((symbol, row) => (symbol === 4 ? [row] : [])),
      entry.role === "melon" ? [0] : entry.role === "middleCherry" ? [2] : [],
      entry.key,
    );
    assert.equal(
      left.indexOf(2),
      entry.role === "middleCherry" ? 1 : entry.role === "cherry" ? 2 : -1,
      entry.key,
    );
    if (entry.role === "middleCherry") {
      assert.deepEqual(cells[6], { symbol: 4, lit: false });
      assert.deepEqual(
        cells.flatMap((c, i) => (c.lit ? [i] : [])),
        [3],
      );
    }
    const sevens = new Set(
      cells.flatMap((c, i) =>
        c.symbol === 0 || c.symbol === 3 ? [i % 3] : [],
      ),
    );
    if (entry.bonus) assert.equal(sevens.size, 3, entry.key);
    else assert(sevens.size <= 1, entry.key);
    for (const line of lines) {
      const [a, b, c] = line.map((i) => cells[i].symbol);
      if (
        entry.role === "middleCherry" &&
        line[0] === 0 &&
        line[1] === 4 &&
        a === 5 &&
        b === 5 &&
        c === 5
      )
        continue;
      if (
        (a === b && b === c) ||
        (a === 6 && b === 6 && c === 7) ||
        (line[0] === 3 && a === 1 && b === 4 && c === 5)
      )
        assert(
          line.every((i) => cells[i].lit),
          entry.key + " " + line.join("-"),
        );
    }
  }
});
