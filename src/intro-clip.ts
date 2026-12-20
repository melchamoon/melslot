import type { Clip, GameState } from "./engine/types.ts";

type Intro = "drum" | "guitar" | "duo";
// A held song starts on the first playable beat, just like a direct song.
export function introClip(s: GameState, previous: Clip | ""): Intro | "" {
  if (!s.spin) return "";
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
  const song = introClip(s, previous) || undefined;
  const movie = finale ? "finale" : undefined;
  return { song, movie, transition: !song && !suppressTransition } as const;
}
