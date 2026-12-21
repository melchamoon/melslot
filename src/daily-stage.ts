import { boostPhase } from "./engine/boost.ts";
import { parkDisplay } from "./engine/park.ts";
import type { GameState, Random } from "./engine/types.ts";

export const dailyLocations = {
  night: "放課後",
  arcade: "ゲームセンター",
  duo: "ふたりの選曲",
  walk: "帰り道",
  diner: "ファミレス",
  instruments: "楽器屋",
  records: "レコードショップ",
  store: "コンビニ前",
  river: "河川敷",
  outing: "休日のおでかけ",
} as const;
export type DailyPlace = keyof typeof dailyLocations;
export interface DailyStage {
  place: DailyPlace;
  remaining: number;
  pending: boolean;
}

const places = Object.keys(dailyLocations).filter(isDailyPlace);
export function isDailyPlace(value: unknown): value is DailyPlace {
  return typeof value === "string" && Object.hasOwn(dailyLocations, value);
}

export function dailyDuration(r: number) {
  return r < 0.1 ? 24 : r < 0.3 ? 32 : r < 0.7 ? 40 : r < 0.9 ? 48 : 56;
}

export function newDaily(previous?: DailyPlace, rng?: Random): DailyStage {
  const choices = places.filter((place) => place !== previous);
  const [venue, duration] = rng
    ? [rng(), rng()]
    : Array.from(
        crypto.getRandomValues(new Uint32Array(2)),
        (n) => n / 2 ** 32,
      );
  return {
    place: choices[Math.floor(venue * choices.length)],
    remaining: dailyDuration(duration),
    pending: false,
  };
}

export function validDaily(value: unknown): value is DailyStage {
  if (
    !value ||
    typeof value !== "object" ||
    !("place" in value) ||
    !("remaining" in value) ||
    !("pending" in value)
  )
    return false;
  const { place, remaining, pending } = value;
  return (
    isDailyPlace(place) &&
    typeof remaining === "number" &&
    Number.isInteger(remaining) &&
    remaining >= 0 &&
    remaining <= 56 &&
    pending === (remaining === 0)
  );
}

// Only the publicly displayed interval counts. Hidden destinations and
// results must never change the time or choice of an everyday background.
export function dailyGame(s: GameState) {
  return (
    !!s.spin &&
    s.mode === "normal" &&
    !s.cue &&
    !s.spin.verdict &&
    !parkDisplay(s) &&
    !boostPhase(s)
  );
}

// Called after the accepted lever has established which scene takes priority.
export function beginDaily(s: GameState, rng?: Random) {
  if (s.daily.pending && dailyGame(s)) s.daily = newDaily(s.daily.place, rng);
}

export function completeDaily(s: GameState) {
  if (!dailyGame(s) || s.daily.pending) return;
  const remaining = s.daily.remaining - 1;
  s.daily = { ...s.daily, remaining, pending: remaining === 0 };
}
