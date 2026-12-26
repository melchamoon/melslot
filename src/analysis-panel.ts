import type { Action, DataDialog } from "./dom.ts";
import type { Meter, GameState } from "./engine/types.ts";
import { totalMeter } from "./engine/counters.ts";
import { driveRecordLabel } from "./engine/bonus-names.ts";
import { symbolSource } from "./symbols.ts";

const number = (v: number) => v.toLocaleString("ja-JP");
const ratio = (games: number, total: number) =>
  games > 0 && total > 0 && games >= total
    ? "1 / " + number(+(games / total).toFixed(1))
    : "—";
const percent = (n: number, base: number) =>
  base ? ((100 * n) / base).toFixed(1) + "%" : "—";
const unit = (n: number, base: number) =>
  base ? (n / base).toFixed(2) + " 枚" : "—";
const serial = (n: number) => (n > 0 ? "+" : "") + number(n) + " 枚";
function table(head: string[], entries: (string | number | undefined)[][]) {
  return (
    '<table class="counts"><thead><tr>' +
    head.map((v) => "<th>" + v + "</th>").join("") +
    "</tr></thead><tbody>" +
    entries
      .map(
        ([label, total, rate, image]) =>
          '<tr><th scope="row">' +
          (image != null
            ? '<img alt="" src="' + symbolSource(Number(image)) + '">'
            : "") +
          label +
          "</th><td>" +
          total +
          "</td><td>" +
          rate +
          "</td></tr>",
      )
      .join("") +
    "</tbody></table>"
  );
}
function summary(values: (string | number)[][]) {
  return (
    '<div class="highlights">' +
    values
      .map(
        ([name, value]) =>
          "<div><small>" + name + "</small><b>" + value + "</b></div>",
      )
      .join("") +
    "</div>"
  );
}
function report(r: Meter, s: GameState) {
  const cost = r.normalSpent - r.normalPaid;
  const normalRates: [string, number, number?][] = [
    ["共通ベル", r.common, 1],
    ["ベル全体", r.bell, 1],
    ["リプレイ", r.replay, 6],
    ["チェリー", r.cherry, 2],
    ["中段チェリー", r.middleCherry, 2],
    ["スイカ", r.melon, 4],
    ["弱セッション目", r.chance, 7],
    ["強セッション目", r.strong, 7],
    ["プレミア", r.gold, 0],
    ["ハズレ", r.miss],
  ];
  return (
    summary([
      ["集計ゲーム数", number(r.games) + " G"],
      ["差枚", serial(r.paid - r.spent)],
      ["実績出玉率", percent(3 * r.games + r.paid - r.spent, 3 * r.games)],
      ["ボーナス純増", unit(r.bonusPaid - r.bonusSpent, r.bonusGames)],
    ]) +
    "<h3>初当たりと予告　" +
    number(r.normal) +
    " G</h3>" +
    table(
      ["通常＋セッション", "回数", "出現率"],
      [
        ["セッション計", number(r.cz), ratio(r.normal, r.cz)],
        ["超セッション", number(r.high), ratio(r.normal, r.high)],
        ["ライブRUSH初当たり", number(r.at), ratio(r.normal, r.at)],
        ["セッション柄揃い", number(r.reverse), ratio(r.normal, r.reverse)],
      ],
    ) +
    "<h3>小役</h3>" +
    table(
      ["通常＋セッション", "回数", "出現率"],
      normalRates.map(([key, n, id]) => [
        key,
        number(n),
        ratio(r.normal, n),
        id,
      ]),
    ) +
    '<p class="hint">共通ベルはベル全体の内数です。押し順ベルは、1枚だった回も数えます。50枚あたりの回転数は' +
    (cost > 0
      ? ((50 * r.normal) / cost).toFixed(1) + " G"
      : "差枚がマイナスのときに表示します") +
    "。</p>" +
    "<h3>セッションと押し順</h3>" +
    table(
      ["種別", "成功 / 挑戦", "成功率"],
      (
        [
          ["セッション", r.clearance, r.attempts],
          ["超セッション", r.highClear, r.highAttempts],
          ["和楽器セッション", r.extraClear, r.extraAttempts],
          ["押し順ナビ", r.nav - r.mistakes, r.nav],
        ] as const
      ).map(([name, hits, n]) => [
        name,
        number(hits) + " / " + number(n),
        percent(hits, n),
      ]),
    ) +
    "<h3>大当たり　" +
    number(r.hits) +
    " 回</h3>" +
    table(
      ["内訳", "回数", "割合"],
      (
        [
          ["赤7", r.red, 0],
          ["ダブル", r.double, 0],
          ["青7", r.blue, 3],
          [driveRecordLabel(r.legend), r.legend, 7],
        ] as const
      ).map(([key, n, id]) => [key, number(n), percent(n, r.hits), id]),
    ) +
    "<details><summary>集計の条件</summary><p>第3停止が終わったゲームを集計します。セッションの成否は決着したゲームで集計します。途中で別のセッションへ移った場合は集計しません。</p>" +
    "<p>初当たりの出現率は通常時とセッションの合計ゲーム数から計算します。分母が足りない項目には「—」を表示します。</p>" +
    "<p>実績出玉率は差枚を全ゲーム数の3倍で割り、100%に加えた値です。借入は差枚から除外し、ボーナス純増にはプロローグBONUSを含めます。</p>" +
    (s.games !== r.games ? "<p>集計機能追加前のゲームは対象外です。</p>" : "") +
    "</details>"
  );
}
export function resultsPanel(s: GameState, dialog: DataDialog, back: Action) {
  dialog(
    "遊技実績",
    '<div id="analysis">' + report(totalMeter(s.meters), s) + "</div>",
    { id: "returnStats", action: back },
  );
}
