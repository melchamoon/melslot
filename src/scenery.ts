import type { GameState, Random } from "./engine/types.ts";
import { gameZone } from "./engine/zone.ts";
import { screenPlace } from "./story.ts";

// A small change in a familiar room. It says nothing about the wager: the
// draw has its own source and only counts arrivals.
export type Scenery = { place: string; alt: boolean };
export const sceneryRates = {
  duo: 0.125,
  river: 0.125,
  "training-room": 0.125,
} as const;
export type SceneryPlace = keyof typeof sceneryRates;
export function hasScenery(place: unknown): place is SceneryPlace {
  return typeof place === "string" && Object.hasOwn(sceneryRates, place);
}

const display: Random = () =>
  crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

const shownPlace = (s: GameState) =>
  gameZone(s) === "normal" ? screenPlace(s) : "";

export function drawScenery(place: string, rng: Random = display): Scenery {
  return { place, alt: hasScenery(place) && rng() < sceneryRates[place] };
}
// Called once per accepted lever, after the place is settled. Only an arrival
// draws. A save from before this record keeps the picture it was showing.
export function settleScenery(s: GameState, rng: Random = display) {
  const place = shownPlace(s);
  if (!s.scenery) s.scenery = { place, alt: false };
  else if (s.scenery.place !== place) s.scenery = drawScenery(place, rng);
}

// The record belongs to one place. Anywhere else shows its usual picture.
export function altScenery({ scenery }: GameState, place: string) {
  return !!scenery?.alt && scenery.place === place;
}

export function restoreScenery(s: GameState, saved: GameState) {
  const { scenery } = saved;
  if (
    !scenery ||
    typeof scenery !== "object" ||
    typeof scenery.place !== "string" ||
    typeof scenery.alt !== "boolean"
  )
    return;
  const { place, alt } = scenery;
  s.scenery = { place, alt: alt && hasScenery(place) };
}
