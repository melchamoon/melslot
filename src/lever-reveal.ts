import {
  bonusSound,
  lever,
  playAccent,
  playJackpotReveal,
  playSample,
  stopSample,
} from "./audio.ts";
import { finalLeverCue } from "./engine/sound-cues.ts";
import type { Clip, FreezeColor, GameState, Verdict } from "./engine/types.ts";
import { alignsReels } from "./engine/verdict.ts";
import type { reelReveal } from "./reel-reveal.ts";
import type { LeverAccent } from "./reveal-timing.ts";
import { storyCue } from "./st-story.ts";

export function leverRevealTiming(
  spin: GameState["spin"],
  chance: boolean,
  effects: boolean,
) {
  return {
    align: (chance || alignsReels(spin?.verdict)) && effects,
    // A session freeze reveals the previous game's draw on this lever.
    freezeColor: effects ? spin?.freeze : undefined,
  };
}

function playStoryAccent(s: GameState) {
  const cue = storyCue(s);
  if (cue) playSample(cue);
}

export function leverReveal(
  reveal: Pick<ReturnType<typeof reelReveal>, "active" | "start" | "freeze">,
  update: () => void,
  resume: () => void,
) {
  let landingAccent: LeverAccent | undefined;

  function cancel() {
    landingAccent = undefined;
  }

  function finish(s: GameState) {
    delete s.scene;
    if (landingAccent) {
      stopSample("jackpot", 0.09);
      playAccent(landingAccent, s);
    }
    cancel();
    bonusSound(s, true);
    playStoryAccent(s);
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
      freezeColor,
      accent,
      onWin,
    }: {
      from: number[];
      verdict: Verdict | undefined;
      chance: boolean;
      align: boolean;
      freezeColor: FreezeColor | undefined;
      accent: LeverAccent | undefined;
      onWin: (clip: Clip) => void;
    },
  ) {
    const onset = performance.now();
    // The jackpot recording would give the freeze away. The upper live
    // opening also waits until its session symbols have landed.
    const upperOpen = align && verdict?.kind === "upper";
    const heldAccent =
      (freezeColor && verdict?.won) || upperOpen ? accent : undefined;
    cancel();
    if (accent && !heldAccent) playAccent(accent, s);
    else lever();
    // A reversal defers the first rise to the actual story opening.
    if (chance && align) reveal.start(from, "chance", onset);
    if (!reveal.active) playStoryAccent(s);
    const closing = finalLeverCue(s);
    if (closing) playSample(closing);
    if (chance) {
      update();
      return true;
    }
    if (verdict?.won) {
      onWin(verdict.clip);
      const cue = verdict.clip === "session" ? "session" : "bonus";
      const open = (at?: number, origin = from) => {
        // The rainbow reverse rings the bonus notice before the opening.
        if (upperOpen) {
          playJackpotReveal();
          landingAccent = heldAccent;
        } else if (heldAccent) playAccent(heldAccent, s);
        reveal.start(origin, cue, at);
        update();
      };
      if (freezeColor)
        reveal.freeze(from, freezeColor, (to) => open(undefined, to), onset);
      else if (align) open(onset);
      if (!reveal.active) bonusSound(s, true);
      if (align && !reveal.active) {
        delete s.scene;
        resume();
      } else update();
      return true;
    }
    // The failure card owns this cut, including its return to real reels.
    if (verdict || freezeColor) {
      if (freezeColor)
        reveal.freeze(
          from,
          freezeColor,
          () => {
            delete s.scene;
            resume();
          },
          onset,
        );
      update();
      return true;
    }
    return false;
  }

  return { play, finish, cancel };
}
