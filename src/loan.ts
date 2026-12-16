import { loanMedals, wager } from "./engine/medals.ts";
import { $, element } from "./dom.ts";
import type { Action, Dialog } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { asset } from "./files.ts";
import "./styles/loan.css";

function balance(label: string, value: number) {
  const digits = value.toLocaleString("ja-JP");
  return `<div><dt>${label}</dt> <dd><b${digits.length > 13 ? ' class="many"' : ""}>${digits}</b> 枚</dd></div>`;
}

export function showLoan(
  dialog: Dialog,
  state: Pick<GameState, "coins" | "loan">,
  confirm: Action,
) {
  dialog(
    "安心めるちゃもクレジット",
    `<div class="loan-desk">
       <div class="loan-office"><img alt="サングラス姿の二人。葉巻をくわえためるちゃもと、帳簿を持つナギ" hidden></div>
       <div class="loan-ledger">
         <p>${wager}枚掛けに必要なメダルが足りません。</p>
         <dl>${balance("所持", state.coins)}${balance("累計借入", state.loan)}</dl>
         <div class="loan-actions">
           <button class="primary" type="button" id="borrow" aria-describedby="loanTerms">${loanMedals}枚借りる</button>
         </div>
         <p id="loanTerms"><span>ゲーム内専用の無料メダルです。</span><span>課金・換金はありません。</span></p>
       </div>
     </div>`,
  );
  $("borrow").onclick = confirm;
  // Reserve the complete illustration before loading. A slow or missing
  // file cannot move a button out from under a finger or block the loan.
  const art = element(HTMLImageElement, ".loan-office img");
  art.onload = () => {
    art.hidden = false;
  };
  art.src = asset("assets/credit.jpg");
}
