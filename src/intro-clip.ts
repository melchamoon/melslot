import type { Clip, GameState } from "./engine/types.ts";

type Intro = "drum" | "guitar" | "duo" | "encore";
export function deferredMovie(clip: Clip | ""): clip is Intro {
  return (
    clip === "drum" || clip === "guitar" || clip === "duo" || clip === "encore"
  );
}

// A held song starts on the first playable beat, just like a direct song.
export function introClip(s: GameState, previous: Clip | ""): Intro | "" {
  if (!s.spin) return "";
  if (previous === "encore" && s.mode === "rush") return previous;
  const cue = s.cue;
  if (s.mode === "normal" && cue && cue.left === 3 && previous === cue.track)
    return previous;
  return "";
}
