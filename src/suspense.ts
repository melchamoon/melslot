import { playingResult } from "./verdict-still.ts";
import { stories } from "./st-story.ts";
import { $, element } from "./dom.ts";
import { inPractice } from "./engine/practice.ts";
import type { GameState } from "./engine/types.ts";

const card = $("suspense");
const text = element("b", card);
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
let previous: GameState | undefined;

// Only the outgoing scene can influence the question. Even its colour
// must be identical for a win, a miss and an 8G extension.
function question(s: GameState) {
  const old = s.scene;
  if (old?.cue && !inPractice(old.cue)) return "最後の一音は…!?";
  if (old?.mode === "extra") return "響き合うか…!?";
  if (old?.mode === "cz") return "音は重なるか…!?";
  if (old?.story)
    return old.guaranteed ? "最高の一音を、今！" : stories[old.story].question;
  if (old?.phase === "st") return "声は届くか…!?";
  return "つながるか…!?";
}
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
  const line = question(s);
  if (text.textContent !== line) text.textContent = line;
  if (!card.hidden) return;
  card.hidden = false;
  if (!fresh || auto || reduce.matches || s.moviesMode !== "all") return;
  card.animate(
    [
      { translate: "0 0.76em", opacity: 0.04 },
      { translate: "0 0", opacity: 1 },
    ],
    {
      id: "suspense-enter",
      duration: 228,
      easing: "cubic-bezier(.19,.62,.32,1)",
    },
  );
}
