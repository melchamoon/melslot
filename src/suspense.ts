import { playingResult } from "./verdict-still.ts";
import { questionCut } from "./question-cut.ts";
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

export function showSuspense(s: GameState, aligning: boolean, auto = false) {
  const fresh = previous === s;
  previous = s;
  if (
    s.bonusResult ||
    (playingResult(s) && !aligning) ||
    (!s.verdict && !(aligning && s.spin?.verdict))
  ) {
    card.hidden = true;
    return;
  }
  if (!card.hidden && fresh) return;
  const { motif, line } = questionCut(s.scene);
  card.dataset.motif = motif;
  card.toggleAttribute(
    "data-enter",
    fresh && !auto && !reduce.matches && s.moviesMode === "all",
  );
  if (text.textContent !== line) text.textContent = line;
  card.hidden = false;
}
