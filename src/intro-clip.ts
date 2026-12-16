import type { Clip, GameState } from "./engine/types.ts";

type Intro = "drum" | "guitar" | "duo" | "encore";
// A held song starts on the first playable beat, just like a direct song.
export function introClip(s: GameState, previous: Clip | ""): Intro | "" {
  if (!s.spin) return "";
  if (previous === "encore" && s.mode === "rush") return previous;
  const cue = s.cue;
  if (s.mode === "normal" && cue && cue.left === 3 && previous === cue.track)
    return previous;
  return "";
}

export function leverScene(
  s: GameState,
  previous: Clip | "",
  finale: boolean,
  suppressTransition: boolean,
) {
  const intro = introClip(s, previous);
  const song = intro && intro !== "encore" ? intro : undefined;
  const movie = finale ? "finale" : intro === "encore" ? intro : undefined;
  return { song, movie, transition: !song && !suppressTransition } as const;
}
