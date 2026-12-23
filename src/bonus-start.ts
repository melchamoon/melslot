import { playSample } from "./audio.ts";
import { spinCard } from "./spin-card.ts";
import { bonusCaption } from "./bonus-caption.ts";
import { element } from "./dom.ts";
import type { BonusNotice, GameState } from "./engine/types.ts";
import { drawTitle, titleCard } from "./title-card.ts";

const screen = element(".lcd");
const banner = spinCard();
// The words crash on the first beat of the song that each bonus starts.
// The second title of a pair leaves room for the stop order.
const openings = {
  opening: ["prologueStart", "prologueRow"],
  bonus: ["bigStart", "bigRow"],
  double: ["sevenStart", "sevenRow"],
  blue: ["sevenStart", "sevenRow"],
} as const;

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
    award.kind === "legend" ||
    !s.spin ||
    s.spin.verdict ||
    s.bonusResult ||
    s.bonusNotice ||
    s.judge ||
    s.amount ||
    s.mode !== "bonus" ||
    s.bonusType !== award.kind ||
    fast ||
    document.hidden
  )
    return;
  const [free, above] = openings[award.kind];
  const ordered = screen.querySelector("#bonusOrder:not([hidden])");
  const name = ordered ? above : free;
  const card = titleCard(name, ["BONUS ", "START"]);
  card.id = "bonusStart";
  card.setAttribute("role", "status");
  // The counters show the name of the bonus. This one is only read out.
  const type = document.createElement("small");
  type.textContent = bonusCaption(award.kind, award.clip);
  card.prepend(type);
  const { ms, impact } = drawTitle(card, name);
  banner.mount(screen, card, s.spin, ms);
  playSample("bonusStart", impact);
}

// A first or second stop keeps the start legible. The third stop, a
// modal, a transfer or another film immediately gets the stage back.
export function syncBonusStart(s: GameState, paused: boolean) {
  banner.sync(s.spin, paused);
}
