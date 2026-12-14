import assert from "node:assert/strict";
import test from "node:test";
import { initial } from "../src/engine/game.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";

await test("旧保存と引き継ぎのラベルだけ更新し、ID・集計・回転・当落はそのまま", () => {
  const s = initial();
  s.mode = "cz";
  s.left = 4;
  s.games = 100;
  s.cz = 3;
  s.history = [
    { g: 100, diff: -18, label: "上位CZ 突入！" },
    { g: 62, diff: -22, label: "高期待度 ＣＺ" },
    { g: 35, diff: 50, label: "通常ｃｚ" },
    { g: 10, diff: 29, label: "CZ セッション" },
  ];
  s.message = "CLEAR！　CZ突入";
  const old = { s, levels: { fx: 1, music: 1 }, sound: false };
  const data = readTransfer(writeTransfer(old));
  const expected = [
    "和楽器セッション 突入！",
    "超セッション",
    "セッション",
    "セッション",
  ];
  const history = s.history.map((row, i) => ({ ...row, label: expected[i] }));
  assert.deepEqual(data.s, {
    ...s,
    history,
    message: "CLEAR！　セッション突入",
  });
  assert.deepEqual(readTransfer(writeTransfer(data)), data);
});

await test("旧セーブの練習、延長、加速の演出を復元してもゲーム数は表示しない", () => {
  const s = initial();
  for (const [old, label] of [
    ["前兆　ドラム練習", "ドラム練習"],
    ["前兆中", "練習中"],
    ["変換高確", "楽屋"],
    ["変換高確中", "楽屋"],
    ["高確中", "楽屋"],
    ["楽屋ステージ", "楽屋"],
    ["夜の公園ステージへ", "夜の公園へ"],
    ["練習ステージ", "練習"],
    ["前兆ステージ", "練習"],
    ["ステージで共演", "ステージで共演"],
    ["変換予告", "セッション柄揃い当選"],
    ["花揃い当選", "セッション柄揃い当選"],
    [
      "次回の花揃い（セッション当選）",
      "次回のセッション柄揃い（セッション当選）",
    ],
    ["フラワー", "セッション柄"],
    ["花が3つ揃った！", "セッション柄が3つ揃った！"],
    ["変換フラワー揃い", "セッション柄揃い"],
    ["屋上の花火", "屋上の花火"],
    ["HOLD開始！", "ストーリー開始！"],
    ["変換フラワー", "セッション柄"],
    ["8G 通過", "次はギター！"],
    ["８Ｇ通過", "次はギター！"],
    ["＋1G　＋300枚！", "延長！　＋300枚！"],
    ["超加速 4G", "超加速"],
  ]) {
    s.message = old;
    s.history = [{ g: 0, diff: 0, label: old }];
    const saved = readTransfer(
      writeTransfer({ s, levels: { fx: 1, music: 1 }, sound: false }),
    );
    assert.equal(
      saved.s.message,
      label === "次はギター！" ? "練習続行！" : label,
    );
    assert.equal(saved.s.history[0].label, label);
  }
});

await test("セッション目の役名は履歴だけに残して、液晶には戻さない", () => {
  for (const label of ["弱セッション目", "強セッション目"]) {
    const s = initial();
    s.message = label;
    s.history = [{ g: 0, diff: 0, label }];
    const saved = readTransfer(
      writeTransfer({ s, levels: { fx: 1, music: 1 }, sound: false }),
    );
    assert.equal(saved.s.message, "");
    assert.equal(saved.s.history[0].label, label);
  }
});

await test("旧液晶のAT表記を更新し、記録の集計とATTACKなどの単語は維持", () => {
  const s = initial();
  for (const [old, label] of [
    ["上位AT ギターRUSH", "ギターRUSH"],
    ["上位ドラムRUSH", "ドラムRUSH"],
    ["上位アンコール開演！", "アンコール開演！"],
    ["上位ライブRUSH！", "ライブRUSH！"],
    ["上位ライブ　再セット！", "再セット！"],
    ["上位RUSH 復活！", "RUSH 復活！"],
    ["復活！　上位ライブへ", "復活！　ライブへ"],
    ["フィナーレ → 上位ライブ！", "フィナーレ → ライブ！"],
    ["AT アンコール", "アンコール"],
    ["AT継続", "RUSH継続"],
    ["上位ＡＴ終了　払出 320 枚", "RUSH終了　払出 320 枚"],
    ["GREAT！　SOLO ATTACK", "GREAT！　SOLO ATTACK"],
  ]) {
    s.message = old;
    s.history = [{ g: 0, diff: 0, label: old }];
    const saved = readTransfer(
      writeTransfer({ s, levels: { fx: 1, music: 1 }, sound: false }),
    );
    assert.equal(saved.s.message, label);
    assert.equal(saved.s.history[0].label, old);
  }
});

await test("引き継いだ経路の案内を液晶に再掲せず、履歴と実際の結果を保つ", () => {
  const s = initial();
  for (const old of [
    "次のフレーズへ",
    "リハーサルへ",
    "演奏スタート！",
    "次はギター！",
    "押し順ミス",
  ]) {
    s.message = old;
    s.history = [{ g: 0, diff: 0, label: old }];
    const saved = readTransfer(
      writeTransfer({ s, levels: { fx: 1, music: 1 }, sound: false }),
    );
    const expected =
      old === "次はギター！" ? "練習続行！" : old === "押し順ミス" ? old : "";
    assert.equal(saved.s.message, expected);
    assert.deepEqual(saved.s.history, s.history);
  }
});
