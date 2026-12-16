import { playingResult } from "./verdict-still.ts";
import { questionCut, sessionQuestion } from "./question-cut.ts";
import { $, element } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { prepareFocusLines } from "./focus-lines.ts";

const card = $("suspense");
const text = element("b", card);
const backdrop = $("backdrop");
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
let previous: GameState | undefined;

export type QuestionCrop = Pick<
  CSSStyleDeclaration,
  "scale" | "transform" | "transformOrigin"
>;

export function showSuspense(
  s: GameState,
  aligning: boolean,
  auto = false,
  freezing = false,
): QuestionCrop | undefined {
  const fresh = previous === s;
  previous = s;
  // The question stays through the freeze it asks about. Only a win would
  // otherwise keep it, so its color alone must answer.
  if (freezing && !card.hidden) return undefined;
  // A pending session freeze asks the same question whether it won or missed.
  const pending = !!s.verdict || (!s.spin && !!s.czFreeze);
  const result = playingResult(s);
  if (
    s.resultBet ||
    s.bonusResult ||
    (result && !aligning) ||
    (!pending && !(aligning && s.spin?.verdict))
  ) {
    let crop: QuestionCrop | undefined;
    if (
      !card.hidden &&
      !auto &&
      !reduce.matches &&
      result &&
      !result.won &&
      (result.kind === "cz" ||
        result.kind === "high" ||
        result.kind === "extra")
    ) {
      // Sample the paused camera before hiding the question or changing zones.
      const { scale, transform, transformOrigin } = getComputedStyle(backdrop);
      if (scale !== "none") crop = { scale, transform, transformOrigin };
    }
    card.hidden = true;
    return crop;
  }
  if (!card.hidden && fresh) return undefined;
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
  return undefined;
}
