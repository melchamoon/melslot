import { element } from "./dom.ts";
import { leftFirst } from "./engine/spin-draw.ts";
import type { GameState } from "./engine/types.ts";
import "./styles/left-first.css";

const notice = element("#leftFirst");
const [order, cost] = notice.children;

function words(s: GameState) {
  if (
    !leftFirst(s) ||
    s.verdict ||
    s.resultNotice ||
    s.bonusNotice ||
    s.bonusResult
  )
    return undefined;
  if (s.spin?.idle)
    return (
      "このゲームは抽選しません" +
      (s.penalty ? "（ほかに" + s.penalty + "ゲーム）" : "")
    );
  return s.penalty
    ? "このあと" + s.penalty + "ゲームは抽選しません"
    : undefined;
}

// A wrong first stop without navigation costs one game each. The notice stays
// until those games are over, also after a reload. See docs/small-roles.md.
export function showLeftFirst(s: GameState) {
  const text = words(s);
  notice.hidden = !text;
  const lead = text ? "左リールから止めてください" : "";
  if (order.textContent !== lead) order.textContent = lead;
  if (cost.textContent !== (text ?? "")) cost.textContent = text ?? "";
}
