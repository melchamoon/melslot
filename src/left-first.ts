import { element } from "./dom.ts";
import { leftFirst } from "./engine/spin-draw.ts";
import type { GameState } from "./engine/types.ts";
import "./styles/left-first.css";

const notice = element("#leftFirst");
const [order, cost] = notice.children;

function wrongOrder(s: GameState) {
  if (
    !leftFirst(s) ||
    s.verdict ||
    s.resultNotice ||
    s.bonusNotice ||
    s.bonusResult
  )
    return false;
  return !!s.spin?.idle || !!s.penalty;
}
// Only a game without a draw says so. Until then the order alone is shown.
function idleWords(s: GameState) {
  if (!s.spin?.idle) return "";
  return (
    "このゲームは抽選しません" +
    (s.penalty ? "（ほかに" + s.penalty + "ゲーム）" : "")
  );
}

// A wrong first stop without navigation costs one game each. The notice stays
// until those games are over, also after a reload. See docs/small-roles.md.
export function showLeftFirst(s: GameState) {
  const wrong = wrongOrder(s);
  notice.hidden = !wrong;
  const lead = wrong ? "左リールから止めてください" : "";
  const text = wrong ? idleWords(s) : "";
  if (order.textContent !== lead) order.textContent = lead;
  if (cost.textContent !== text) cost.textContent = text;
}
