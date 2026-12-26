import { inPractice, practiceDisplay } from "./engine/practice.ts";
import type { GameState } from "./engine/types.ts";
import { gameZone } from "./engine/zone.ts";
import { screenPlace } from "./story.ts";

export function sceneStage(s: GameState, cue = practiceDisplay(s)) {
  return {
    zone: gameZone(s),
    mode: s.mode,
    track: s.track,
    location: s.mode === "normal" ? screenPlace(s) : "",
    practice: cue ? (inPractice(cue) ? cue.course?.target : "song") : undefined,
  } as const;
}

export type SceneStage = ReturnType<typeof sceneStage>;

export function nextSceneCut(
  s: GameState,
  old: SceneStage,
  held: boolean,
  retry: boolean,
) {
  // The parody fades in on its own, including over a held result.
  if (s.parody) return undefined;
  // The revival flash (or its own dissolve when disabled) replaces the
  // failure card. A generic return cut would cover the new move again.
  if (s.mode === "rush" && s.hold?.pursuit) return undefined;
  const cue = practiceDisplay(s);
  const next = sceneStage(s, cue);
  // An omen begins on the very screen it found, also on a held one.
  if (
    s.pledge?.omen &&
    old.location === next.location &&
    old.practice === next.practice
  )
    return undefined;
  // A result card can cover a stage that is already updating underneath.
  const same = held || old.mode === "finale" ? "return" : undefined;
  if (next.zone === "normal") {
    if (next.location === "training-room" || next.location === "night-park")
      return old.location === next.location ? same : next.location;
    if (old.zone !== next.zone || same) return "return";
    if (old.location !== next.location) return "place";
    if (s.spin?.boostView) return same;
  }
  if (cue?.course && inPractice(cue)) {
    const { target, marks } = cue.course;
    if (old.practice === target) return retry ? "retry" : same;
    if (target === 8 && !marks.length) return "practice";
    return "next";
  }
  if (
    old.zone !== next.zone ||
    (next.zone === "at" && old.track !== next.track)
  )
    return "return";
  return same;
}
