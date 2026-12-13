import { $ } from "./dom.ts";
import { machineTitle } from "./brand.ts";
import type { Action, Dialog } from "./dom.ts";
import type { GameState, Snapshot } from "./engine/types.ts";
import { readTransfer, writeTransfer } from "./storage.ts";

const fmt = (n: number) => n.toLocaleString("ja-JP");
export function transferPanel(
  current: () => Snapshot,
  dialog: Dialog,
  confirm: (saved: Snapshot) => boolean,
  back: Action,
) {
  const old = current();
  dialog(
    "データ引き継ぎ",
    "<p>今のメダル、途中のリール、設定、ストーリーをまとめて移せます。引き継ぎには同じゲームの保存ファイルを使います。</p>" +
      "<h3>このブラウザ</h3><p>" +
      summary(old.s) +
      "</p>" +
      '<button id="exportSave" class="primary">保存ファイルを書き出す</button>' +
      "<h3>別のデータを読み込む</h3>" +
      "<p>ファイルを選んだ後、内容を確認してから置き換えます。</p>" +
      '<input type="file" accept=".json,application/json" hidden id="saveFile"><button id="importSave">ファイルを選択</button>' +
      '<div id="importInfo" aria-live="polite"></div>' +
      '<p class="hint">データは端末内で処理されます。引き継ぎ後は回転予約が解除されます。</p><button id="transferBack">遊技データに戻る</button>',
  );
  const file = $("saveFile"),
    info = $("importInfo");
  $("exportSave").onclick = () => {
    const data = writeTransfer(old);
    const path = URL.createObjectURL(
      new Blob([data], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = path;
    link.download =
      "melslot-" +
      new Date().toISOString().slice(0, 10) +
      "-" +
      old.s.games +
      "G.json";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(path), 30000);
  };
  $("importSave").onclick = () => file.click();
  $("transferBack").onclick = back;
  file.onchange = async () => {
    const input = file.files?.[0];
    if (!input) return;
    file.value = "";
    info.replaceChildren();
    try {
      if (input.size > 262144) throw Error("too large");
      const next = readTransfer(await input.text());
      if (!info.isConnected) return;
      const p = document.createElement("p");
      p.textContent =
        "読込先　" + summary(next.s) + "。今のデータを上書きします。";
      const accept = document.createElement("button");
      accept.className = "primary";
      accept.id = "confirmImport";
      accept.textContent = "このデータで上書きする";
      accept.onclick = () => {
        if (!confirm(next)) {
          info.textContent =
            "保存領域を利用できないため、引き継げませんでした。";
        }
      };
      const cancel = document.createElement("button");
      cancel.id = "cancelImport";
      cancel.textContent = "やめる";
      cancel.onclick = () => {
        info.replaceChildren();
        $("importSave").focus();
      };
      info.append(p, accept, cancel);
      cancel.focus();
    } catch {
      info.textContent =
        "ファイルを読み込めません。「" +
        machineTitle +
        "」で書き出した保存ファイルを選んでください。";
    }
  };
}
function summary(s: GameState) {
  return (
    fmt(s.games) +
    " G　所持 " +
    fmt(s.coins) +
    " 枚　ライブRUSH " +
    fmt(s.at) +
    " 回" +
    (s.spin
      ? "（回転中）"
      : s.attack
        ? "（PUSH中）"
        : s.bet
          ? "（投入済み）"
          : "")
  );
}
