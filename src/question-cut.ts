import { inPractice } from "./engine/practice.ts";
import type { SceneHold } from "./engine/types.ts";
import { stories } from "./st-story.ts";

// A miss with a pending freeze is still in the session. A win has left it,
// so both read the same question from the session they were played in.
export function sessionQuestion(extra: boolean, high: boolean) {
  if (extra) return { motif: "festival", line: "響き合うか…!?" };
  return { motif: high ? "encore" : "session", line: "音は重なるか…!?" };
}

// Do not pass the settled game, the reserved verdict, or even the next
// scene here. The entering colour belongs to the picture the player saw.
export function questionCut(old: SceneHold | undefined) {
  if (old?.cue && !inPractice(old.cue))
    return { motif: "song", line: "最後の一音は…!?" };
  if (old?.mode === "extra" || old?.mode === "cz")
    return sessionQuestion(old.mode === "extra", !!old.readout?.high);
  if (old?.story)
    return {
      motif: "story",
      line: old.guaranteed ? "最高の一音を、今！" : stories[old.story].question,
    };
  if (old?.phase === "st") return { motif: "story", line: "声は届くか…!?" };
  return { motif: "opening", line: "つながるか…!?" };
}
