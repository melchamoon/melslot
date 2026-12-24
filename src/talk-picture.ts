import type { DailyStage } from "./daily-stage.ts";
import { isOutingArt, pictures } from "./outing.ts";
import type { Talk } from "./talk-script.ts";
import { talkArt } from "./talks.ts";

// The pictures of these shared conversations show the two in their jerseys.
const jerseys = new Set(["invite", "key"]);

// A place keeps its picture for the whole conversation, so the picture on
// screen at the lever decides which words make sense. See docs/talks.md.
export function suits(talk: Talk, { place, outing }: DailyStage) {
  // The two wear their own clothes on a holiday.
  if (jerseys.has(talk.pool))
    return place !== "outing" || !talkArt(talk).length;
  return talk.pictures?.includes(outing?.art ?? pictures[place][0][0]) ?? true;
}

// The first picture of the place that the conversation was written for.
export function talkPicture(talk: Talk, place: DailyStage["place"]) {
  for (const art of talk.pictures ?? [])
    if (isOutingArt(art, place)) return art;
  return undefined;
}
