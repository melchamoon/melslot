import { freezePlan } from "./freeze-plan.ts";
import { bonusSound, lever, playAccent, playSample } from "./audio.ts";
import type { Clip, FreezeColor, GameState, Verdict } from "./engine/types.ts";
import { alignsReels } from "./engine/verdict.ts";
import type { reelReveal } from "./reel-reveal.ts";
import type { LeverAccent } from "./reveal-timing.ts";
import { storyCue } from "./st-story.ts";
import { hidesOrder } from "./stop-order.ts";
import { rareNavigation } from "./play-lines.ts";
import { displayedScene } from "./scene-view.ts";
import { sessionRoom } from "./session-shot.ts";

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
  function finish(s: GameState) {
    delete s.scene;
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
    const lock =
      freezeColor &&
      freezePlan(
        freezeColor,
        !!verdict?.won,
        sessionRoom(displayedScene(s)) ?? "studio",
      );
    // The jackpot recording would give the freeze away.
    const heldAccent = freezeColor && verdict?.won ? accent : undefined;
    if (accent && !heldAccent) playAccent(accent, s);
    if (s.spin?.nav && !hidesOrder(s)) playSample("navLever");
    else if ((!accent || heldAccent) && !rareNavigation(s) && !storyCue(s))
      lever();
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
      const open = (at?: number, origin = from) => {
        if (heldAccent) playAccent(heldAccent, s);
        reveal.start(origin, cue, at);
        update();
      };
      if (lock) reveal.freeze(from, lock, (to) => open(undefined, to), onset);
      else if (align) open(onset);
      if (!reveal.active) bonusSound(s, true);
      if (align && !reveal.active) {
        delete s.scene;
        resume();
      } else update();
      return true;
    }
    // The failure card owns this cut, including its return to real reels.
    if (verdict || lock) {
      if (lock)
        reveal.freeze(
          from,
          lock,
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

  return { play, finish };
}
