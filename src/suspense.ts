import { playingResult } from "./verdict-still.ts";
import { questionCut, sessionQuestion } from "./question-cut.ts";
import { $, element } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import "./styles/question-beat.css";

const card = $("suspense");
const text = element("b", card);
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const wings = document.createElement("div");
wings.className = "question-wings";
wings.setAttribute("aria-hidden", "true");
wings.append(document.createElement("i"), document.createElement("i"));
card.append(wings);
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
  // A pending session freeze asks the same question, won or not, so the
  // card itself never tells a mid-session win from a miss.
  const pending = !!s.verdict || (!s.spin && !!s.czFreeze);
  if (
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
  card.toggleAttribute(
    "data-enter",
    fresh && !auto && !reduce.matches && s.moviesMode === "all",
  );
  if (text.textContent !== line) text.textContent = line;
  card.hidden = false;
}
