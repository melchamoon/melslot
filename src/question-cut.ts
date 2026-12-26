import { inPractice } from "./engine/practice.ts";
import type { SceneHold } from "./engine/types.ts";
import { omenVow } from "./omen-lines.ts";

import { stories } from "./st-story.ts";

// The outgoing scene determines which question to ask.
export function questionCut(old: SceneHold | undefined) {
  // A promised bonus has nothing to ask.
  if (old?.omen) return { motif: "vow", line: omenVow(old.omen) };
  if (old?.cue && !inPractice(old.cue))
    return { motif: "song", line: "最後の一音は…!?" };
  if (old?.story)
    return {
      motif: "story",
      line: old.guaranteed ? "最高の一音を、今！" : stories[old.story].question,
    };
  if (old?.phase === "st") return { motif: "story", line: "声は届くか…!?" };
  return { motif: "opening", line: "つながるか…!?" };
}
