import { bonusSound, noticeShown, playAccent, playSample } from "./audio.ts";
import type { Clip, GameState, Verdict } from "./engine/types.ts";
import { alignsReels } from "./engine/verdict.ts";
import type { reelReveal } from "./reel-reveal.ts";
import type { LeverAccent } from "./reveal-timing.ts";
import { storyCue } from "./st-story.ts";
import { rareNavigation } from "./play-lines.ts";

export function leverRevealTiming(
  spin: GameState["spin"],
  chance: boolean,
  effects: boolean,
) {
  return {
    align: (chance || alignsReels(spin?.verdict)) && effects,
  };
}

function playStoryAccent(s: GameState) {
  const cue = storyCue(s);
  if (cue) playSample(cue);
  return !!cue;
}

export function leverReveal(
  reveal: Pick<ReturnType<typeof reelReveal>, "active" | "start">,
  /** Told when a cue takes the place of the start of the reels. */
  answer: () => void,
  update: () => void,
  resume: () => void,
) {
  function finish(s: GameState) {
    delete s.scene;
    bonusSound(s, true);
    noticeShown(s);
    if (playStoryAccent(s)) answer();
    resume();
  }

  // Return whether this reveal owns the lever's screen transition.
  function play(
    s: GameState,
    {
      from,
      verdict,
      chance,
      align,
      accent,
      onWin,
    }: {
      from: number[];
      verdict: Verdict | undefined;
      chance: boolean;
      align: boolean;
      accent: LeverAccent | undefined;
      onWin: (clip: Clip) => void;
    },
  ) {
    const onset = performance.now();
    if (accent) playAccent(accent, s);
    if (s.spin?.nav) playSample("navLever");
    if (accent || s.spin?.nav || rareNavigation(s) || storyCue(s)) answer();
    // Keep reel navigation, but let the parody own this lever even while
    // its artwork loads. No stage title or entry may hold the reels.
    if (s.parody) {
      update();
      return true;
    }
    // A reversal defers the first rise to the actual story opening.
    if (chance && align) reveal.start(from, "chance", onset);
    if (!reveal.active) playStoryAccent(s);
    if (chance) {
      update();
      return true;
    }
    if (verdict?.won) {
      onWin(verdict.clip);
      const cue = verdict.clip === "session" ? "session" : "bonus";
      if (align) reveal.start(from, cue, onset);
      if (!reveal.active) {
        bonusSound(s, true);
        noticeShown(s);
      }
      if (align && !reveal.active) {
        delete s.scene;
        resume();
      } else update();
      return true;
    }
    // The failure card owns this cut, including its return to real reels.
    if (verdict) {
      update();
      return true;
    }
    return false;
  }

  return { play, finish };
}
