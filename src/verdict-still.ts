import type { GameState, Verdict } from "./engine/types.ts";
import { asset } from "./files.ts";

// Only retain the picture, never the old question, counters or controls.
// beginReels hands the same verdict to this spin. A reload or a fresh game
// cannot pick up another spin's art, even if the outcome is identical.
const stills = new WeakMap<Verdict, string>();

// The saved card belongs to this lever, while s.verdict already describes
// the next one. Never surface a second outcome before the next valid spin.
export function playingResult(s: GameState) {
  if (s.bonusResult) return undefined;
  return s.resultNotice ?? s.bonusNotice ?? s.spin?.verdict;
}

export function rememberVerdict(s: GameState, screen: HTMLElement) {
  const verdict = s.verdict;
  if (!verdict || s.bonusResult || stills.has(verdict)) return;
  const source = verdict.story
    ? 'url("' + asset("assets/st-" + verdict.story + ".jpg") + '")'
    : getComputedStyle(screen).backgroundImage;
  stills.set(verdict, source);
}

export function useVerdictStill(card: HTMLElement, verdict: Verdict) {
  const still = stills.get(verdict);
  if (still) card.style.setProperty("--outgoing", still);
  else card.style.removeProperty("--outgoing");
  // The story may be restored mid-failure without its outgoing scene.
  if (verdict.story && !verdict.won)
    card.style.setProperty(
      "--still",
      'url("' + asset("assets/st-" + verdict.story + ".jpg") + '")',
    );
}
