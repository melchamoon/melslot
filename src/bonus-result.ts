import { bonusCaption } from "./bonus-caption.ts";
import { element } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import "./styles/bonus-result.css";

const result = document.createElement("div");
result.id = "bonusResult";
result.hidden = true;
result.setAttribute("role", "status");
result.setAttribute("aria-atomic", "true");
element(".lcd").append(result);

// Shared titles keep the same name on the win and the actual payout.
const title = document.createElement("b");
const payout = document.createElement("strong");
const medals = document.createElement("span");
medals.dataset.paid = "";
payout.append("払出", medals, "枚");
const games = document.createElement("span");
games.dataset.games = "";
const next = document.createElement("small");
const footer = document.createElement("div");
footer.append(games, next);
const lights = document.createElement("i");
lights.setAttribute("aria-hidden", "true");
result.append(lights, title, payout, footer);

let previous: GameState["bonusResult"] = null;
export function showBonusResult(s: GameState, active: boolean) {
  const card = s.bonusResult;
  result.hidden = !card || !active;
  if (previous === card) return;
  previous = card;
  if (!card) return;
  result.dataset.kind = card.kind;
  title.textContent = bonusCaption(card.kind, card.clip) + "　RESULT";
  medals.textContent = card.paid.toLocaleString();
  games.textContent =
    (card.partial ? "復元後 " : "") +
    "消化 " +
    card.games.toLocaleString() +
    " G";
  next.textContent = s.verdict ? "まだ続く…!?" : "";
}
