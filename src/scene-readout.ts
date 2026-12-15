import type { GameState, Meter, Setting } from "./engine/types.ts";
import { validLive } from "./engine/results.ts";
import { isInstrument } from "./engine/instruments.ts";
import { emptyMeter, sanitizeMeters } from "./engine/counters.ts";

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
  secret: boolean;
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
    secret: s.secret,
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
    typeof r.secret !== "boolean" ||
    (r.stamps !== null &&
      (!Number.isInteger(r.stamps) || r.stamps < 0 || r.stamps > 12)) ||
    !Array.isArray(r.skills) ||
    r.skills.length !== 4 ||
    !r.skills.every((level) => [0, 1, 2].includes(level)) ||
    typeof r.doubleNext !== "boolean" ||
    ![1, 2, 3, 4, 5, 6].includes(r.setting)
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
export function hideResult(s: GameState, r: Readout) {
  Object.assign(s, counters(r));
  s.high = r.high;
  s.track = r.track;
  s.secret = r.secret;
  s.skills = r.skills;
  s.stamps = r.stamps;
  s.doubleNext = r.doubleNext;
  s.meters = { ...s.meters, [r.setting]: r.meter };
  s.history = s.history.filter((item) => item.g < s.games);
  s.lives = s.lives.filter((item) => item.end < s.games);
  s.live = r.live;
  s.lastClip = "";
  s.finales = r.finales;
}
