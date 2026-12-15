import { debugBuild } from "./build.ts";
import { $ } from "./dom.ts";
import type { Action, Dialog } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { liveNet } from "./engine/results.ts";
import { resultsPanel } from "./analysis-panel.ts";
import { trend } from "./trend.ts";

const number = (n: number) => n.toLocaleString("ja-JP");
const signed = (n: number) => (n > 0 ? "+" : "") + number(n);
function rows(entries: Record<string, string>) {
  return (
    "<dl>" +
    Object.entries(entries)
      .map(
        ([label, value]) =>
          "<div><dt>" + label + "</dt><dd>" + value + "</dd></div>",
      )
      .join("") +
    "</dl>"
  );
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
          (r.net == null ? "" : r.games + " G　差枚 " + signed(r.net) + " 枚") +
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
export function showStats(s: GameState, dialog: Dialog, transfer: Action) {
  const plot = trend(s);
  dialog(
    "遊技データ",
    plot.html +
      '<button id="openAnalysis">出玉率・小役・セッション成功率</button>' +
      rows({
        総回転数: number(s.games) + " G",
        ライブRUSH間: number(s.since) + " G",
        セッション突入: number(s.cz) + " 回",
        ライブRUSH初当たり: number(s.at) + " 回",
        大当たり: number(s.hits) + " 回",
        "DUAL DRIVE": number(s.legends) + " 回",
        和楽器セッション: number(s.extra) + " 回",
        上位ライブ突入: number(s.top) + " 回",
        フィナーレ: number(s.finales) + " 回",
        ...(s.live
          ? {
              今回のライブ差枚: signed(liveNet(s) ?? 0) + " 枚",
              次の完走まで:
                number(
                  Math.max(0, 2400 + (s.live.anchor || 0) - (liveNet(s) ?? 0)),
                ) + " 枚",
            }
          : {}),
        ライブ最大払い出し: number(s.best) + " 枚",
        累計借入: number(s.loan) + " 枚",
        ...(debugBuild ? { 強制フラグ使用: number(s.forced) + " 回" } : {}),
      }) +
      runList(s) +
      '<button id="transfer">データ引き継ぎ</button>' +
      '<h3>当選履歴</h3><div id="history"></div>',
  );
  plot.wire();
  $("openAnalysis").onclick = () =>
    resultsPanel(s, dialog, () => showStats(s, dialog, transfer));
  $("transfer").onclick = transfer;
  const history = $("history");
  if (!s.history.length) history.textContent = "まだ当選履歴はありません。";
  for (const { g, label, diff } of s.history) {
    const row = document.createElement("div");
    for (const text of [number(g) + "G", label, signed(diff) + "枚"]) {
      const cell = document.createElement("span");
      cell.textContent = text;
      row.append(cell);
    }
    history.append(row);
  }
}
