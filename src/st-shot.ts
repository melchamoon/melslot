import { stories, type StoryFrame } from "./st-story.ts";

export type CloseUp = "drum" | "string" | "duo";

interface Shot {
  light: "search" | "knock" | "strum" | "cross";
  close?: CloseUp;
  side: "left" | "right" | "both";
  duration: number;
}

// A hanging phrase lingers; a quick reply cuts in more briskly. This only
// changes the portrait animation. The next stop still replaces it at once.
export function closeUpTime(shot: Shot, text?: string) {
  const { close, duration } = shot;
  if (!text || !close || close === "duo") return duration;
  if (text.endsWith("…")) return duration + 120;
  if (text.length <= 10 && text.endsWith("！")) return duration - 60;
  if (text.endsWith("。")) return duration + 50;
  return duration;
}

// Only events already visible on the LCD can direct a shot. In particular,
// there is no access to a pending win, the reel symbols or the remaining Gs.
export function storyShot(
  { story, step }: Pick<StoryFrame, "story" | "step">,
  stops: number,
): Shot | undefined {
  if (step === "win" || step === "miss" || step === "v") return undefined;
  const end = step === "suspense";
  if ((end && stops !== 3) || (step === "final" && stops === 3))
    return undefined;
  const scene = stories[story];
  const last = typeof step !== "number";
  const [lead] = last ? scene.final : scene.build[step - 1];
  const drum = stops < 2 ? lead === "M" : lead === "N";
  const side = drum ? "left" : "right";
  const solo = drum ? "drum" : "string";
  if (story === "count") {
    // The pair find each other in the dark by the click of the sticks.
    if (!stops) return { light: "search", side, duration: last ? 680 : 950 };
    if (stops === 2)
      return { light: "knock", side, close: solo, duration: 710 };
    return { light: "knock", side: "both", duration: end ? 960 : 490 };
  }
  if (story === "answer") {
    // On the solo, reverse the direction of the pick stroke for the reply.
    if (stops === 1 || stops === 2)
      return { light: "strum", side, close: solo, duration: last ? 830 : 620 };
    return { light: "strum", side, duration: end ? 780 : 475 };
  }
  // In unison the two sight lines meet on the downbeat. Let the last
  // glance linger in the space above the unanswered question.
  if (stops === 3)
    return {
      light: "cross",
      side: "both",
      close: "duo",
      duration: end ? 1180 : 860,
    };
  if (!stops) return { light: "cross", side: "both", duration: 740 };
  return { light: "cross", side, close: solo, duration: last ? 760 : 660 };
}
