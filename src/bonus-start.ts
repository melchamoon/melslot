import { bonusCaption } from "./bonus-caption.ts";
import { element } from "./dom.ts";
import type { BonusNotice, GameState } from "./engine/types.ts";
import { symbolSource } from "./symbols.ts";
import "./styles/bonus-start.css";

const screen = element(".lcd");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
let active: { card: HTMLElement; game: GameState["spin"] } | undefined;
let expiry: ReturnType<typeof setTimeout> | undefined;

function dismiss() {
  clearTimeout(expiry);
  active?.card.remove();
  active = undefined;
}
motion.addEventListener("change", dismiss);

type Banner = Pick<BonusNotice, "kind" | "clip">;

// Snapshot the card before the first paid lever consumes it. W and blue
// first play for the amount, so neither starts at the seven landing.
export function openingAward(s: GameState): Banner | null {
  const kind =
    s.judge?.step === "seven" && s.judge.kind === "bonus"
      ? "bonus"
      : s.amountResult?.kind;
  return kind ? { kind, clip: kind } : s.bonusNotice;
}

export function bonusStart(s: GameState, award: Banner, fast: boolean) {
  if (
    award.kind === "judge" ||
    !s.spin ||
    s.spin.verdict ||
    s.bonusResult ||
    s.bonusNotice ||
    s.judge ||
    s.amount ||
    (s.mode !== "bonus" && s.mode !== "legend") ||
    s.bonusType !== award.kind ||
    s.moviesMode === "off" ||
    fast ||
    document.hidden
  )
    return;
  dismiss();
  const card = document.createElement("div");
  card.id = "bonusStart";
  card.setAttribute("role", "status");
  card.dataset.kind = award.kind;
  card.toggleAttribute(
    "data-still",
    s.moviesMode === "major" || motion.matches,
  );
  const type = document.createElement("b");
  type.textContent = bonusCaption(award.kind, award.clip);
  if (award.kind !== "opening" && award.kind !== "legend") {
    const seven = document.createElement("i");
    const symbol = award.kind === "blue" ? 3 : 0;
    const pair = award.kind === "double" || award.kind === "episode";
    for (let i = 0; i < (pair ? 2 : 1); i++) {
      const icon = new Image();
      icon.src = symbolSource(symbol);
      icon.alt = "";
      seven.append(icon);
    }
    type.prepend(seven);
  }
  const word = document.createElement("strong");
  word.dataset.word = "BONUS START";
  word.textContent = word.dataset.word;
  card.append(type, word);
  screen.append(card);
  active = { card, game: s.spin };
  expiry = setTimeout(dismiss, 1250);
}

// A first or second stop keeps the start legible. The third stop, a
// modal, a transfer or another film immediately gets the stage back.
export function syncBonusStart(s: GameState, paused: boolean) {
  if (active && (paused || active.game !== s.spin)) dismiss();
}
