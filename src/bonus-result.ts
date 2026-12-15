import { $, element } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { asset } from "./files.ts";
import { medalWings } from "./reward-marquee.ts";
import { payoutSteps } from "./reward-steps.ts";
import "./styles/bonus-result.css";

const result = document.createElement("div");
result.id = "bonusResult";
result.hidden = true;
result.setAttribute("role", "status");
result.setAttribute("aria-atomic", "true");
element(".lcd").append(result);

const payout = document.createElement("strong");
const medals = document.createElement("span");
medals.dataset.paid = "";
medals.setAttribute("aria-hidden", "true");
payout.setAttribute("role", "group");
payout.append("TOTAL", medals, "枚");
const lights = document.createElement("i");
lights.setAttribute("aria-hidden", "true");
lights.innerHTML = medalWings;
result.append(lights, payout);

const resultArt = {
  opening: "opening",
  double: "double",
  blue: "sky",
  legend: null,
} as const;

function displayPaid(paid: number) {
  const { text, digits, places, strength } = payoutSteps(paid);
  result.dataset.strength = strength;
  payout.setAttribute("aria-label", "TOTAL " + text + "枚");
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
  if (!card || result.hidden) {
    previous = null;
    return;
  }
  if (previous === card) return;
  previous = card;
  // A live stop reuses the in-memory state. A reload, import or another
  // tab's settlement provides a new state and shows the completed sleeve.
  result.toggleAttribute("data-arrival", moving);
  result.dataset.kind = card.kind;
  const art = card.kind === "bonus" ? s.track : resultArt[card.kind];
  if (art) {
    const url = new URL(
      asset("assets/bonus-result-" + art + ".jpg"),
      result.baseURI,
    );
    result.style.setProperty("--result-art", 'url("' + url.href + '")');
  } else {
    result.style.removeProperty("--result-art");
  }
  result.toggleAttribute("data-art", !!art);
  displayPaid(card.paid);
}
