import { $ } from "./dom.ts";
import { latest } from "./engine/results.ts";
import type { GameState, LiveSummary } from "./engine/types.ts";
import { asset } from "./files.ts";
import { liveResult, liveShots, liveTier } from "./live-result.ts";
import { playingResult } from "./verdict-still.ts";
import "./styles/live-result.css";

const recap = $("recap");
const amount = $("tourValue");
const label = document.createElement("span");
label.id = "tourLabel";
label.textContent = "総払出";
label.setAttribute("aria-hidden", "true");
amount.before(label);

const still = document.createElement("div");
still.id = "tourStill";
still.setAttribute("aria-hidden", "true");
const shade = document.createElement("div");
shade.id = "tourShade";
shade.setAttribute("aria-hidden", "true");
recap.prepend(still, shade);

const best = document.createElement("strong");
best.id = "tourBest";
best.hidden = true;
best.setAttribute("role", "img");
best.setAttribute("aria-label", "ライブ総払出の自己新記録");
const toggle = document.createElement("button");
toggle.type = "button";
toggle.id = "tourToggle";
toggle.setAttribute(
  "aria-controls",
  "tourName tourLabel tourValue tourChain tourDiff tourLine tourBest",
);
recap.append(best, toggle);

function picture(only: boolean) {
  recap.toggleAttribute("data-picture", only);
  toggle.textContent = only ? "結果へ" : "絵を見る";
}
toggle.onclick = () => picture(!recap.hasAttribute("data-picture"));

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

function display(run: LiveSummary, visits: number) {
  const card = liveResult(run, visits);
  recap.dataset.tier = String(card.tier);
  recap.classList.toggle("record", card.record);
  recap.toggleAttribute("data-wide", card.wide);
  best.hidden = !card.record;
  best.textContent = card.record ? "NEW BEST" : "";
  still.replaceChildren(image(card.tier));
  $("tourName").textContent = "LIVE RESULT";
  label.textContent = run.upper ? "上位ライブ　総払出" : "総払出";
  amount.setAttribute("role", "group");
  amount.setAttribute(
    "aria-label",
    label.textContent + " " + card.text + " 枚",
  );
  amount.style.setProperty("--places", String(card.places));
  const figures = card.digits.map((part, i) => {
    const digit = textSpan(part);
    digit.dataset.figure = part;
    digit.setAttribute("aria-hidden", "true");
    digit.style.setProperty("--step", String(i));
    return digit;
  });
  const unit = textSpan(" 枚");
  unit.setAttribute("aria-hidden", "true");
  amount.replaceChildren(...figures, unit);
  const chain = $("tourChain");
  chain.replaceChildren(textSpan(card.combo));
  if (card.duration) chain.prepend(textSpan(card.duration), "　");
  const diff = $("tourDiff");
  diff.replaceChildren();
  if (card.net) diff.append("差枚 ", textSpan(card.net), " 枚");
  $("tourLine").textContent = card.line;
}

function sessionFailure() {
  // Before verdicts were introduced, a failed CZ could be saved at rest.
  still.replaceChildren();
  recap.dataset.tier = "0";
  best.hidden = true;
  best.textContent = "";
  recap.classList.remove("record");
  recap.removeAttribute("data-wide");
  $("tourName").textContent = "SESSION RESULT";
  amount.removeAttribute("aria-label");
  amount.removeAttribute("role");
  amount.textContent = "セッション失敗";
  $("tourChain").textContent = "通常ステージへ";
  $("tourDiff").textContent = "";
  $("tourLine").textContent = "最後の一音、ずれちゃったね。";
}

const reduce = matchMedia("(prefers-reduced-motion: reduce)");
reduce.addEventListener("change", () => recap.removeAttribute("data-arrival"));
let game: GameState | undefined;
export function showRecap(s: GameState) {
  const fresh = game === s;
  game = s;
  const covered = s.verdict || s.bonusResult || playingResult(s);
  if (!covered && s.mode === "rush") image(liveTier(s));
  const retry = !covered && s.retry && !s.spin && s.mode === "normal";
  const run = covered || retry ? null : latest(s);
  if (!run && !retry) {
    if (!recap.hidden) {
      recap.hidden = true;
      recap.removeAttribute("data-id");
      recap.removeAttribute("data-arrival");
      picture(false);
      recap.classList.remove("record", "failed");
      still.replaceChildren();
      pending = undefined;
    }
    return;
  }
  const moving =
    fresh &&
    !document.hidden &&
    !$("panel").open &&
    !reduce.matches &&
    !recap.closest("[data-calm]");
  if (!moving) recap.removeAttribute("data-arrival");
  const id = run ? JSON.stringify(run) : "retry";
  if (fresh && recap.dataset.id === id) return;
  recap.dataset.id = id;
  picture(false);
  recap.classList.toggle("failed", retry);
  recap.toggleAttribute("data-arrival", moving && !!run);
  if (run) display(run, s.at);
  else sessionFailure();
  recap.hidden = false;
}
