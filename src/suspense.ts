import { pendingSession } from "./engine/session-signal.ts";
import { shout } from "./st-shout.ts";
import { playingResult, rememberFraming } from "./verdict-still.ts";
import { questionCut } from "./question-cut.ts";
import { $, element } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { prepareFocusLines } from "./focus-lines.ts";

const card = $("suspense");
const text = element("b", card);
let previous: GameState | undefined;

export function showSuspense(s: GameState, aligning: boolean, auto = false) {
  const fresh = previous === s;
  previous = s;
  if (
    pendingSession(s.verdict) ||
    (aligning && s.spin?.verdict?.won && s.spin.verdict.session) ||
    s.resultBet ||
    s.bonusResult ||
    (playingResult(s) && !aligning) ||
    (!s.verdict && !(aligning && s.spin?.verdict))
  ) {
    if (!card.hidden) rememberFraming(s);
    card.hidden = true;
    return false;
  }
  if (!card.hidden && fresh) return true;
  const { motif, line } = questionCut(s.scene);
  card.dataset.motif = motif;
  card.toggleAttribute("data-hot", !!s.scene?.hotQuestion);
  card.toggleAttribute("data-enter", fresh && !auto);
  const isShout = motif === "story" && !!s.scene?.story;
  card.toggleAttribute("data-shout", isShout);
  if (isShout) text.replaceChildren(shout(line));
  else text.textContent = line;
  if (card.hidden) prepareFocusLines();
  card.hidden = false;
  return true;
}
