import { rewardDigits } from "./reward-digits.ts";
import { $ } from "./dom.ts";
import { latest } from "./engine/results.ts";
import type { GameState, LiveSummary } from "./engine/types.ts";
import { asset } from "./files.ts";
import { liveShots, liveTier } from "./live-result.ts";
import { payoutSteps } from "./reward-steps.ts";
import { playingResult } from "./verdict-still.ts";
import "./styles/live-result.css";

const recap = $("recap");
const amount = $("tourValue");

const still = document.createElement("div");
still.id = "tourStill";
still.setAttribute("aria-hidden", "true");
recap.prepend(still);

// Keep just one full-size image. Decode during a public ST, never in
// response to a pending win. A late load can only reveal its own node.
let pending: HTMLImageElement | undefined;
function image(tier: number) {
  const { file, fallback } = liveShots[tier];
  if (pending?.dataset.shot === file) return pending;
  const art = new Image();
  pending = art;
  art.alt = "";
  art.decoding = "async";
  art.dataset.shot = file;
  art.onload = () => art.setAttribute("data-ready", "");
  art.onerror = () => {
    if (pending !== art) return;
    if (art.hasAttribute("data-fallback")) {
      pending = undefined;
      art.remove();
      return;
    }
    art.setAttribute("data-fallback", "");
    art.src = asset("assets/" + fallback + ".jpg");
  };
  art.src = asset("assets/" + file + ".jpg");
  return art;
}

function textSpan(text: string) {
  const span = document.createElement("span");
  span.textContent = text;
  return span;
}

function display(run: LiveSummary) {
  const tier = liveTier(run);
  const { text, digits, places } = payoutSteps(run.paid);
  recap.dataset.tier = String(tier);
  still.replaceChildren(image(tier));
  amount.setAttribute("role", "group");
  amount.setAttribute("aria-label", "TOTAL " + text + " 枚");
  amount.style.setProperty("--places", String(places));
  const unit = textSpan(" 枚");
  unit.setAttribute("aria-hidden", "true");
  amount.replaceChildren(...rewardDigits(digits, "figure"), unit);
}

let game: GameState | undefined;
export function showRecap(s: GameState) {
  const fresh = game === s;
  game = s;
  const covered = s.verdict || s.bonusResult || playingResult(s);
  if (!covered && s.mode === "rush") image(liveTier(s));
  const run = s.resultBet && !s.bonusResult ? latest(s) : null;
  if (!run) {
    if (!recap.hidden) {
      recap.hidden = true;
      recap.removeAttribute("data-id");
      recap.removeAttribute("data-arrival");
      still.replaceChildren();
      pending = undefined;
    }
    return false;
  }
  const moving =
    fresh &&
    !document.hidden &&
    !$("panel").open &&
    !recap.closest("[data-calm]");
  if (!moving) recap.removeAttribute("data-arrival");
  const id = JSON.stringify(run);
  if (fresh && recap.dataset.id === id) return true;
  recap.dataset.id = id;
  recap.toggleAttribute("data-arrival", moving);
  display(run);
  recap.hidden = false;
  return true;
}
