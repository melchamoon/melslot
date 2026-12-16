import { isSetting } from "./engine/settings.ts";
import type { GameState, Meter, Setting } from "./engine/types.ts";
import { validLive } from "./engine/results.ts";
import { isInstrument } from "./engine/instruments.ts";
import { emptyMeter, sanitizeMeters } from "./engine/counters.ts";
import { stampCapacity } from "./engine/stamp.ts";

const labels = [
  "at",
  "hits",
  "cz",
  "extra",
  "top",
  "legends",
  "chain",
  "points",
  "boost",
] as const;
type Counts = Pick<GameState, (typeof labels)[number]>;
export interface Readout extends Counts {
  track: GameState["track"];
  high: boolean;
  setting: Setting;
  meter: Meter;
  finales: number;
  live: GameState["live"];
  stamps: number | null;
  skills: number[];
  doubleNext: boolean;
}

function counters(s: Counts): Counts {
  const { at, hits, cz, extra, top, legends, chain, points, boost } = s;
  return { at, hits, cz, extra, top, legends, chain, points, boost };
}

// Only a single meter (the wager's setting) can have changed. Keep the
// outgoing public figures until the lever, never the entire prior save.
export function beforeReadout(s: GameState): Readout {
  const setting = s.spin?.setting ?? s.setting;
  return {
    ...counters(s),
    setting,
    track: s.track,
    high: s.high,
    finales: s.finales,
    live: s.live ? { ...s.live } : null,
    stamps: s.stamps,
    skills: s.skills.slice(),
    doubleNext: s.doubleNext,
    meter: { ...(s.meters[setting] ?? emptyMeter()) },
  };
}
export function finaleCount(saved: {
  finales: number;
  movies?: { finale?: number };
}) {
  const count = saved.finales ?? saved.movies?.finale;
  return typeof count === "number" && Number.isSafeInteger(count) && count >= 0
    ? count
    : 0;
}
export function validReadout(
  r: Readout & { movies?: { finale?: number } },
  state: GameState,
) {
  if (
    !r ||
    !validLive({ ...state, live: r.live }) ||
    !labels.every((k) => Number.isSafeInteger(r[k]) && r[k] >= 0) ||
    !isInstrument(r.track) ||
    typeof r.high !== "boolean" ||
    (r.stamps !== null &&
      (!Number.isInteger(r.stamps) ||
        r.stamps < 0 ||
        r.stamps > stampCapacity)) ||
    !Array.isArray(r.skills) ||
    r.skills.length !== 4 ||
    !r.skills.every((level) => [0, 1, 2].includes(level)) ||
    typeof r.doubleNext !== "boolean" ||
    !isSetting(r.setting)
  )
    return false;
  const clean = sanitizeMeters({ [r.setting]: r.meter })[r.setting];
  if (!clean) return false;
  r.meter = clean;
  r.finales = finaleCount(r);
  delete r.movies;
  return true;
}

// The panel reads the same public progress as the LCD.
// Game count and medals have settled, but a new event or meter
// must not reveal the result before the next lever announces it.
export function displayedReadout(
  {
    games,
    meters,
    history,
    lives,
  }: Pick<GameState, "games" | "meters" | "history" | "lives">,
  r: Readout,
) {
  return {
    ...counters(r),
    high: r.high,
    track: r.track,
    skills: r.skills,
    stamps: r.stamps,
    doubleNext: r.doubleNext,
    meters: { ...meters, [r.setting]: r.meter },
    history: history.filter((item) => item.g < games),
    lives: lives.filter((item) => item.end < games),
    live: r.live,
    lastClip: "" as const,
    finales: r.finales,
  };
}
