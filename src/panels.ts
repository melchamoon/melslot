import { $ } from "./dom.ts";
import type { Action, DataDialog } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { driveRecordLabel, revealedDrives } from "./engine/bonus-names.ts";
import { liveNet } from "./engine/results.ts";
import { resultsPanel } from "./analysis-panel.ts";
import { trend } from "./trend.ts";

const number = (n: number) => n.toLocaleString("ja-JP");
const signed = (n: number) => (n > 0 ? "+" : "") + number(n);
function stat(label: string, value: string) {
  return `<div><dt>${label}</dt><dd>${value}</dd></div>`;
}
function runList(s: GameState) {
  if (!s.lives.length) return "";
  return (
    "<details><summary>ライブリザルト　直近" +
    s.lives.length +
    "件</summary>" +
    s.lives
      .map((r) => {
        return (
          '<div class="run"><b>' +
          (r.upper ? "上位ライブ　" : "ライブRUSH　") +
          r.chain +
          "連　" +
          number(r.paid) +
          "枚払出</b><br>" +
          r.games +
          " G　差枚 " +
          signed(r.net) +
          " 枚" +
          "<small>" +
          number(r.end) +
          " G 終了" +
          "</small></div>"
        );
      })
      .join("") +
    "</details>"
  );
}
export function showStats(s: GameState, dialog: DataDialog, transfer: Action) {
  const plot = trend(s);
  // An outgoing scene already carries the counters and history from
  // before the win. Do not hide the pending award a second time.
  const judge = s.scene?.readout ? null : s.judge;
  const drives = s.scene?.readout ? s.legends : revealedDrives(s);
  dialog(
    "遊技データ",
    plot.html +
      '<button id="openAnalysis">出玉率・小役・セッション成功率</button>' +
      "<dl>" +
      stat("総回転数", number(s.games) + " G") +
      stat("ライブRUSH間", number(s.since) + " G") +
      stat("セッション突入", number(s.cz) + " 回") +
      stat("ライブRUSH初当たり", number(s.at) + " 回") +
      stat("大当たり", number(s.hits) + " 回") +
      stat(driveRecordLabel(drives), number(drives) + " 回") +
      stat("和楽器セッション", number(s.extra) + " 回") +
      stat("上位ライブ突入", number(s.top) + " 回") +
      stat(s.finales > 0 ? "フィナーレ" : "？？？", number(s.finales) + " 回") +
      (s.live
        ? stat("今回のライブ差枚", signed(liveNet(s) ?? 0) + " 枚") +
          stat(
            "次の完走まで",
            number(Math.max(0, 2400 + s.live.anchor - (liveNet(s) ?? 0))) +
              " 枚",
          )
        : "") +
      stat("ライブ最大払い出し", number(s.best) + " 枚") +
      stat("累計借入", number(s.loan) + " 枚") +
      (s.skills?.spent
        ? stat("スキル購入累計", number(s.skills.spent) + " 枚")
        : "") +
      "</dl>" +
      runList(s) +
      '<button id="transfer">データ引き継ぎ</button>' +
      '<h3>当選履歴</h3><div id="history"></div>',
  );
  plot.wire();
  $("openAnalysis").onclick = () => {
    if (!judge?.drive)
      return resultsPanel(s, dialog, () => showStats(s, dialog, transfer));
    const meter = s.meters[judge.setting];
    const meters = {
      ...s.meters,
      [judge.setting]: { ...meter, legend: meter.legend - 1, judging: 1 },
    };
    resultsPanel({ ...s, meters }, dialog, () =>
      showStats(s, dialog, transfer),
    );
  };
  $("transfer").onclick = transfer;
  const history = $("history");
  if (!s.history.length) history.textContent = "まだ当選履歴はありません。";
  for (const [index, { g, label, diff }] of s.history.entries()) {
    const row = document.createElement("div");
    const title = index === 0 && judge?.drive ? "ボーナス確定！" : label;
    for (const text of [number(g) + "G", title, signed(diff) + "枚"]) {
      const cell = document.createElement("span");
      cell.textContent = text;
      row.append(cell);
    }
    history.append(row);
  }
}
