import { finalCut } from "./engine/hold-story.ts";
import type { GameState } from "./engine/types.ts";
import { stories, type StoryFrame } from "./st-story.ts";

export type CloseUp = "drum" | "string" | "duo";

interface Shot {
  light: "search" | "knock" | "strum" | "cross" | "prism";
  side: "left" | "right" | "both";
  duration: number;
}

// Only events already visible on the LCD can direct a shot. In particular,
// there is no access to a pending win, the reel symbols or the remaining Gs.
// Before the closing turn the stops only move light. Portraits are kept for
// the closing cut-in so that a close-up always means that cut-in.
export function storyShot(
  { story, step }: Pick<StoryFrame, "story" | "step">,
  stops: number,
): Shot | undefined {
  if (typeof step !== "number") return undefined;
  const [lead] = stories[story].build[step - 1];
  const drum = stops < 2 ? lead === "M" : lead === "N";
  const side = drum ? "left" : "right";
  // The two reflections follow the exchange.
  if (step === 5)
    return {
      light: "prism",
      side: stops === 3 ? "both" : side,
      duration: [1120, 540, 910, 760][stops],
    };
  if (story === "count") {
    // The pair find each other in the dark by the click of the sticks.
    if (!stops) return { light: "search", side, duration: 950 };
    if (stops === 2) return { light: "knock", side, duration: 710 };
    return { light: "knock", side: "both", duration: 490 };
  }
  if (story === "answer") {
    // On the solo, reverse the direction of the pick stroke for the reply.
    if (stops === 1 || stops === 2)
      return { light: "strum", side, duration: 620 };
    return { light: "strum", side, duration: 475 };
  }
  // In unison the two sight lines meet on the downbeat.
  if (stops === 3) return { light: "cross", side: "both", duration: 860 };
  if (!stops) return { light: "cross", side: "both", duration: 740 };
  return { light: "cross", side, duration: 660 };
}

const solo = { count: "drum", answer: "string", unison: "duo" } as const;

// Only the order in which stops were accepted matters, never the reel index.
// Read the colour on the first stop, not while painting the closing title.
export function lastShot(s: GameState, auto: boolean, reduced: boolean) {
  if (
    !s.hold?.story ||
    s.spin?.stopped.length !== 1 ||
    auto ||
    s.moviesMode === "off"
  )
    return undefined;
  const cut = finalCut(s);
  if (cut === "none") return undefined;
  return {
    cut,
    close: cut === "red" ? "duo" : solo[s.hold.story],
    still: reduced || s.moviesMode === "major",
  };
}

// One lens stop per public colour. The room for the drummer's raised
// hands and the two outer players is tighter than in the guitar solo.
const enlargement = {
  count: [1, 1.045, 1.09, 1.135, 1.18],
  answer: [1, 1.098, 1.143, 1.188, 1.233],
  unison: [1, 1.04, 1.08, 1.12, 1.16],
} as const;

export function storyZoom({
  story,
  level,
}: Pick<StoryFrame, "story" | "level">) {
  return enlargement[story][level - 1] ?? 1;
}
