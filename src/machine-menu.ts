import { $ } from "./dom.ts";
import type { Action, Dialog } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { asset } from "./files.ts";
import { symbols } from "./engine/game.ts";
import { strips, position } from "./engine/reels.ts";
export function quickMenu() {
  return (
    '<nav class="library jumps" aria-label="設定メニュー">' +
    '<button data-jump="howto">遊び方</button><button data-jump="controlTitle">操作</button>' +
    '<button data-jump="soundTitle">音量</button><button id="stripGuide">配列</button></nav>'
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
  const names = [
    "赤7",
    "ベル",
    "チェリー",
    "青7",
    "スイカ",
    "BAR",
    "ピエロ",
    "金7",
  ];
  const center = strips.map((_, i) =>
    s.spin && !s.spin.stopped.includes(i) ? null : position(s, i),
  );
  const cells = strips[0]
    .map(
      (_, k) =>
        '<tr><th scope="row">' +
        (k + 1) +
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
              asset("assets/reels/" + symbols[symbol] + ".png") +
              '"></td>'
            );
          })
          .join("") +
        "</tr>",
    )
    .join("");
  dialog(
    "リール配列",
    '<p class="hint">各21コマ。金枠は停止中の中段です。図柄は上から下へ流れ、1番の次に21番が中段を通ります。</p>' +
      '<div class="strip-layout"><table><thead><tr><th>NO.</th><th>左</th><th>中</th><th>右</th></tr></thead><tbody>' +
      cells +
      "</tbody></table></div>" +
      '<p class="hint">本編では当選図柄を自動で引き込みます。ベルの押し順を間違えると1枚です。</p>' +
      '<button id="backToMenu">設定へ戻る</button>',
  );
  $("backToMenu").onclick = back;
}
