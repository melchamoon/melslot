import { queueAwardFilm, clearAwardFilm } from "./award-film.ts";
import { startsDrive } from "./engine/legend.ts";
import { bonusCaption } from "./bonus-caption.ts";
import { element } from "./dom.ts";
import type { BonusNotice, GameState } from "./engine/types.ts";
import { marquee } from "./reward-marquee.ts";
import { symbolSource } from "./symbols.ts";
import "./styles/bonus-start.css";

const screen = element(".lcd");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
let active: { card: HTMLElement; game: GameState["spin"] } | undefined;
let driveIntro: GameState["spin"] = null;
let expiry: ReturnType<typeof setTimeout> | undefined;

function dismiss() {
  clearTimeout(expiry);
  active?.card.remove();
  active = undefined;
}
motion.addEventListener("change", dismiss);

type Banner = Pick<BonusNotice, "kind" | "clip">;

// Red sevens enter payout on their next spin. Blue plays for its amount first.
export function openingAward(s: GameState): Banner | null {
  const kind =
    s.judge?.step === "seven" && s.judge.kind !== "blue"
      ? s.judge.kind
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
  // The special film belongs to the first real DRIVE spin. Waiting for
  // it is optional, and quick stops always expose the original cameras.
  if (startsDrive(s, award) && s.moviesMode === "all") {
    const stage = screen.querySelector<HTMLElement>("#driveStage");
    if (stage) {
      driveIntro = s.spin;
      queueAwardFilm(stage, "legend");
    }
  }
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
  const words = ["BONUS", "START"].map((text) => {
    const part = document.createElement("span");
    part.textContent = part.dataset.word = text;
    return part;
  });
  word.append(words[0], " ", words[1]);
  // Once the lettering has landed the marquee folds into the top of the
  // same strip. A first stop may fold it sooner, even with rapid inputs.
  words[1].onanimationend = (event) => {
    if (event.animationName === "opening-drum") card.dataset.folded = "";
  };
  if (card.hasAttribute("data-still")) card.dataset.folded = "";
  card.innerHTML = marquee;
  card.append(type, word);
  screen.append(card);
  active = { card, game: s.spin };
  expiry = setTimeout(dismiss, 1250);
}

// A first or second stop keeps the start legible. The third stop, a
// modal, a transfer or another film immediately gets the stage back.
export function syncBonusStart(s: GameState, paused: boolean) {
  if (
    driveIntro &&
    (paused ||
      driveIntro !== s.spin ||
      driveIntro.stopped.length ||
      s.moviesMode !== "all")
  ) {
    driveIntro = null;
    clearAwardFilm();
  }
  if (!active) return;
  if (paused || active.game !== s.spin) return dismiss();
  // Retarget the two moving beams on a fast first or second stop. The
  // banner itself never moves into the stop lanes or resets its clock.
  const reel = s.spin?.stopped.at(-1);
  if (reel != null) {
    active.card.dataset.reel = String(reel);
    active.card.dataset.folded = "";
  }
}
