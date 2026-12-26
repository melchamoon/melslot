import type { GameState, Technique, Verdict } from "./engine/types.ts";
import { $ } from "./dom.ts";
import { asset } from "./files.ts";

// Only retain the picture, never the old question, counters or controls.
// beginReels hands the same verdict to this spin. A reload or a fresh game
// cannot pick up another spin's art, even if the outcome is identical.
const stills = new WeakMap<Verdict, string>();

// The saved card belongs to this lever, while s.verdict already describes
// the next one. Never surface a second outcome before the next valid spin.
export function playingResult(s: GameState) {
  if (s.bonusResult || s.parody) return undefined;
  return s.resultNotice ?? s.bonusNotice ?? s.spin?.verdict;
}

export function rememberVerdict(s: GameState, screen: HTMLElement) {
  const verdict = s.verdict;
  if (!verdict || verdict.story || s.bonusResult || stills.has(verdict)) return;
  stills.set(verdict, getComputedStyle(screen).backgroundImage);
}

// The question's camera leaves in the same update as its words. Keep the crop
// of that moment, so the curtain falls on the picture exactly as it was framed.
type Framing = Pick<
  CSSStyleDeclaration,
  "scale" | "transform" | "transformOrigin"
>;
const framings = new WeakMap<Verdict, Framing>();
export function rememberFraming(s: GameState) {
  const verdict = playingResult(s);
  if (verdict?.kind !== "song") return;
  const { scale, transform, transformOrigin } = getComputedStyle($("backdrop"));
  framings.set(verdict, { scale, transform, transformOrigin });
}
export const framingOf = (verdict: Verdict) => framings.get(verdict);

// CSS resolves a custom property's relative URL against the stylesheet
// using it. Resolve against the HTML page before handing it to either layer.
export function storyStill(
  move: Technique,
  base: string,
  art: "move" | "close" | "fail" = "move",
) {
  const url = new URL(asset(`assets/st-${art}-${move}.jpg`), base);
  return 'url("' + url.href + '")';
}

export function useVerdictStill(card: HTMLElement, verdict: Verdict) {
  // A saved story can restore its picture without the outgoing DOM.
  if (verdict.story && verdict.move && !verdict.won) {
    const move = verdict.move;
    card.style.setProperty(
      "--outgoing",
      storyStill(move, card.baseURI, "close"),
    );
    card.style.setProperty("--still", storyStill(move, card.baseURI, "fail"));
    return;
  }
  const still =
    verdict.story && verdict.move
      ? storyStill(verdict.move, card.baseURI)
      : stills.get(verdict);
  card.style.backgroundSize = verdict.story ? "115% auto" : "";
  if (still) card.style.setProperty("--outgoing", still);
  else card.style.removeProperty("--outgoing");
}
