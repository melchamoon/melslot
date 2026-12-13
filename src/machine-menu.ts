import { $ } from "./dom.ts";
import type { Action, Dialog } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { barLabel, symbolSource, symbolNames } from "./symbols.ts";
import { strips, position } from "./engine/reels.ts";
import { displayedScene } from "./scene-view.ts";
import { hasUnread } from "./story.ts";
export function quickMenu(s: GameState) {
  return (
    '<button id="story" aria-label="金ネームへの道">' +
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6C9 4 5 4 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/></svg>' +
    "<span>金ネームへの道<small>物語・演出図鑑・楽曲</small></span>" +
    (hasUnread(displayedScene(s)) ? "<b>未読</b>" : "") +
    '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg></button>' +
    '<nav class="library jumps" aria-label="設定メニュー">' +
    '<button data-jump="howto">遊び方</button><button data-jump="controlTitle">操作</button>' +
    '<button data-jump="soundTitle">音量</button><button id="stripGuide">配列</button>' +
    '<button id="payoutTable">配当表</button></nav>'
  );
}
export function bindMenu(s: GameState, dialog: Dialog, back: Action) {
  for (const jump of document.querySelectorAll<HTMLElement>("[data-jump]")) {
    jump.onclick = () => {
      const id = jump.dataset.jump;
      if (!id) return;
      const el = $(id);
      if (el instanceof HTMLDetailsElement) el.open = true;
      el.scrollIntoView({ block: "start" });
      (el.querySelector("summary") || el).focus({ preventScroll: true });
    };
  }
  $("stripGuide").onclick = () => showStrips(s, dialog, back);
}
function showStrips(s: GameState, dialog: Dialog, back: Action) {
  const names = symbolNames;
  const center = strips.map((_, i) =>
    s.spin && !s.spin.stopped.includes(i) ? null : position(s, i),
  );
  const cells = strips[0]
    .map(
      (_, k) =>
        '<tr><th scope="row">' +
        String(strips[0].length - k).padStart(2, "0") +
        "</th>" +
        strips
          .map((row, i) => {
            const symbol = row[k];
            const active = center[i] === k;
            return (
              "<td" +
              (active ? ' class="centerCell"' : "") +
              '><img alt="' +
              names[symbol] +
              (active ? "（停止中段）" : "") +
              '" src="' +
              symbolSource(symbol) +
              '">' +
              barLabel(symbol) +
              "</td>"
            );
          })
          .join("") +
        "</tr>",
    )
    .join("");
  dialog(
    "リール配列",
    '<p class="hint">各20コマ。金枠は停止中の中段です。図柄は上から下へ流れ、20番の次は01番です。</p>' +
      '<div class="strip-layout"><table><thead><tr><th>NO.</th><th>左</th><th>中</th><th>右</th></tr></thead><tbody>' +
      cells +
      "</tbody></table></div>" +
      '<p class="hint">目押し中も回転速度は変わりません。BARは左中段、スイカは左上・中段・右下を狙います。当選を知らせる花の3つ揃いは自動です。7の目押しは不要です。</p>' +
      '<button id="backToMenu">設定へ戻る</button>',
  );
  $("backToMenu").onclick = back;
}
