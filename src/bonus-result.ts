import { bonusCaption } from "./bonus-caption.ts";
import { $, element } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { medalWings } from "./reward-marquee.ts";
import { payoutSteps } from "./reward-steps.ts";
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
const payoutLabel = document.createElement("span");
const medals = document.createElement("span");
medals.dataset.paid = "";
medals.setAttribute("aria-hidden", "true");
payout.setAttribute("role", "group");
payout.append(payoutLabel, medals, "枚");
const games = document.createElement("span");
games.dataset.games = "";
const next = document.createElement("small");
const footer = document.createElement("div");
footer.append(games, next);
const lights = document.createElement("i");
lights.setAttribute("aria-hidden", "true");
lights.innerHTML = medalWings;
result.append(lights, title, payout, footer);

function displayPaid(paid: number, label: string) {
  const { text, digits, places, strength } = payoutSteps(paid);
  result.dataset.strength = strength;
  payoutLabel.textContent = label;
  payout.setAttribute("aria-label", label + " " + text + "枚");
  medals.style.setProperty("--places", String(places));
  medals.replaceChildren(
    ...digits.map((part, i) => {
      const digit = document.createElement("span");
      digit.dataset.digit = digit.textContent = part;
      digit.style.setProperty("--step", String(i));
      return digit;
    }),
  );
}

const motion = matchMedia("(prefers-reduced-motion: reduce)");
motion.addEventListener("change", () => result.removeAttribute("data-arrival"));
let previous: GameState["bonusResult"] = null;
let game: GameState | undefined;
export function showBonusResult(s: GameState, active: boolean) {
  const card = s.bonusResult;
  result.hidden = !card || !active;
  const fresh = s === game;
  game = s;
  const moving =
    fresh &&
    !result.hidden &&
    !document.hidden &&
    !$("panel").open &&
    !motion.matches &&
    !result.closest("[data-calm]");
  if (!moving) result.removeAttribute("data-arrival");
  if (previous === card) return;
  previous = card;
  if (!card) return;
  // A live stop reuses the in-memory state. A reload, import or another
  // tab's settlement provides a new state and shows the completed sleeve.
  result.toggleAttribute("data-arrival", moving);
  result.dataset.kind = card.kind;
  title.textContent = bonusCaption(card.kind, card.clip) + "　RESULT";
  const opening = card.kind === "opening";
  displayPaid(card.paid, opening ? "TOTAL" : "払出");
  games.hidden = opening;
  games.textContent = "消化 " + card.games.toLocaleString() + " G";
  const liveNext =
    s.mode === "rush" &&
    (s.phase === "intro" || s.phase === "main") &&
    !s.hold &&
    !s.judge &&
    s.lastClip !== "finale";
  next.textContent = s.verdict
    ? "まだ続く…!?"
    : liveNext
      ? "NEXT ライブRUSH"
      : "";
}
