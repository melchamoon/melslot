import type { Clip, GameState } from "./engine/types.ts";
import { inPractice, practiceChange } from "./engine/practice.ts";

type Intro = "drum" | "guitar" | "duo" | "encore";
export function deferredMovie(clip: Clip | ""): clip is Intro {
  return (
    clip === "drum" || clip === "guitar" || clip === "duo" || clip === "encore"
  );
}

// Previous is supplied only for a held transition, such as a direct song
// or an AT encore. An ordinary 8G/16G introduction already ran on its draw.
export function introClip(s: GameState, previous: Clip | ""): Intro | "" {
  if (!s.spin) return "";
  const next = practiceChange(s);
  if (next && !inPractice(next)) return next.track;
  if (previous === "encore" && s.mode === "rush") return previous;
  const cue = s.cue;
  if (s.mode === "normal" && cue && cue.left === 3 && previous === cue.track)
    return previous;
  return "";
}
