import { debugBuild } from "./build.ts";
import { $ } from "./dom.ts";
import type { Action, Dialog } from "./dom.ts";
import type { Meter, GameState } from "./engine/types.ts";
import { emptyMeter, totalMeter } from "./engine/counters.ts";
import { asset } from "./files.ts";
import { symbols } from "./engine/game.ts";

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
const settingOptions = [0, 1, 2, 3, 4, 5, 6];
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
            ? '<img alt="" src="' +
              asset("assets/reels/" + symbols[Number(image)] + ".png") +
              '">'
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
    ["スイカ", r.melon, 4],
    ["チャンス目", r.chance, 5],
    ["強チャンス目", r.strong, 5],
    ["金7", r.gold, 7],
    ["ハズレ", r.miss],
  ];
  if (r.seven) normalRates.push(["赤・青7", r.seven, 0]);
  return (
    summary([
      ["集計ゲーム数", number(r.games) + " G"],
      ["差枚", serial(r.paid - r.spent)],
      ["実績出玉率", percent(3 * r.games + r.paid - r.spent, 3 * r.games)],
      ["ボーナス純増", unit(r.bonusPaid - r.bonusSpent, r.bonusGames)],
    ]) +
    (debugBuild && r.forced
      ? '<p class="notice">強制フラグ使用 ' +
        number(r.forced) +
        " Gを含む実績です。</p>"
      : "") +
    "<h3>初当たりと予告　" +
    number(r.normal) +
    " G</h3>" +
    table(
      ["通常時＋CZ", "回数", "出現率"],
      [
        ["CZ全体", number(r.cz), ratio(r.normal, r.cz)],
        ["超セッション", number(r.high), ratio(r.normal, r.high)],
        ["AT初当たり", number(r.at), ratio(r.normal, r.at)],
        ["逆回転", number(r.reverse), ratio(r.normal, r.reverse)],
      ],
    ) +
    "<h3>小役</h3>" +
    table(
      ["通常時＋CZ", "回数", "出現率"],
      normalRates.map(([key, n, id]) => [
        key,
        number(n),
        ratio(r.normal, n),
        id,
      ]),
    ) +
    '<p class="hint">共通ベルはベル全体の内数です。50枚あたりの回転数は' +
    (cost > 0
      ? ((50 * r.normal) / cost).toFixed(1) + " G"
      : "差枚がマイナスのときに表示します") +
    "。</p>" +
    "<h3>セッションと押し順</h3>" +
    table(
      ["種別", "成功 / 挑戦", "成功率"],
      (
        [
          ["通常CZ", r.clearance, r.attempts],
          ["超セッション", r.highClear, r.highAttempts],
          ["上位CZ", r.extraClear, r.extraAttempts],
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
          ["エピソード", r.episode, 0],
          ["青7", r.blue, 3],
          ["プレミア", r.premium, 7],
          ["DUAL DRIVE", r.legend, 7],
        ] as const
      ).map(([key, n, id]) => [key, number(n), percent(n, r.hits), id]),
    ) +
    "<details><summary>集計の条件</summary><p>第3停止が終わったゲームを集計します。CZの成否は決着したゲームで集計します。途中で別のCZへ移った場合は集計しません。</p>" +
    "<p>初当たりの出現率は通常時とCZの合計ゲーム数から計算します。分母が足りない項目には「—」を表示します。</p>" +
    "<p>実績出玉率は差枚を全ゲーム数の3倍で割り、100%に加えた値です。借入は差枚から除外し、ボーナス純増にはATオープニングを含めます。ダブルにはカウントダウン当選を含みます。</p>" +
    (s.games !== totalMeter(s.meters).games
      ? "<p>集計機能追加前のゲームは対象外です。</p>"
      : "") +
    "</details>"
  );
}
export function resultsPanel(s: GameState, dialog: Dialog, back: Action) {
  if (!debugBuild) {
    dialog(
      "遊技実績",
      '<div id="analysis">' +
        report(totalMeter(s.meters), s) +
        '</div><button id="returnStats">遊技データへ</button>',
    );
    $("returnStats").onclick = back;
    return;
  }
  dialog(
    "設定別の遊技実績",
    '<nav class="meter-tabs" aria-label="集計する設定">' +
      settingOptions
        .map(
          (n) =>
            '<button data-setting="' +
            n +
            '" aria-label="' +
            (n ? "設定" + n + "で絞り込む" : "全設定の合計") +
            '">' +
            (n || "合計") +
            "</button>",
        )
        .join("") +
      "</nav>" +
      '<div id="analysis"></div><button id="returnStats">遊技データへ</button>',
  );
  const options = document.querySelectorAll<HTMLElement>("[data-setting]");
  function display(n: number) {
    for (const opt of options)
      opt.setAttribute(
        "aria-pressed",
        String(Number(opt.dataset.setting) === n),
      );
    const values = n ? s.meters[n] || emptyMeter() : totalMeter(s.meters);
    $("analysis").innerHTML = report(values, s);
  }
  for (const opt of options)
    opt.onclick = () => display(Number(opt.dataset.setting));
  $("returnStats").onclick = back;
  display(0);
}
