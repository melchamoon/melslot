import { playingResult } from "./verdict-still.ts";
import { questionCut, sessionQuestion } from "./question-cut.ts";
import { $, element } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { prepareFocusLines } from "./focus-lines.ts";

const card = $("suspense");
const text = element("b", card);
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
let previous: GameState | undefined;

export function showSuspense(
  s: GameState,
  aligning: boolean,
  auto = false,
  freezing = false,
) {
  const fresh = previous === s;
  previous = s;
  // The question stays through the freeze it asks about. Only a win would
  // otherwise keep it, so its color alone must answer.
  if (freezing && !card.hidden) return;
  // A pending session freeze asks the same question whether it won or missed.
  const pending = !!s.verdict || (!s.spin && !!s.czFreeze);
  if (
    s.resultBet ||
    s.bonusResult ||
    (playingResult(s) && !aligning) ||
    (!pending && !(aligning && s.spin?.verdict))
  ) {
    card.hidden = true;
    return;
  }
  if (!card.hidden && fresh) return;
  const { motif, line } =
    !s.scene && (s.mode === "cz" || s.mode === "extra") && s.czFreeze
      ? sessionQuestion(s.mode === "extra", s.high)
      : questionCut(s.scene);
  card.dataset.motif = motif;
  card.toggleAttribute("data-hot", !!(s.scene?.hotQuestion ?? s.czHotQuestion));
  card.toggleAttribute("data-enter", fresh && !auto && !reduce.matches);
  if (text.textContent !== line) text.textContent = line;
  if (card.hidden) prepareFocusLines();
  card.hidden = false;
}
