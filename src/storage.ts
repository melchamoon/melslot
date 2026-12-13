import { debugBuild } from "./build.ts";
import { debugPreferences } from "./debug/preferences.ts";
import { lockCabinet } from "./release.ts";
import type {
  Hold,
  Spin,
  GameState,
  Snapshot,
  Levels,
} from "./engine/types.ts";
import { sanitizeMeters } from "./engine/counters.ts";
import { validLegendRoll, validLegend } from "./engine/legend.ts";
import { isAtTrack } from "./tracks.ts";
import { timingRange } from "./timing.ts";
import { validScores } from "./chart.ts";
import { validLive, validSummary } from "./engine/results.ts";
import { validAttack } from "./engine/attack.ts";
import { library } from "./collection.ts";
import { initial, roles, symbols } from "./engine/game.ts";
import { restoreReels } from "./engine/reels.ts";
import { isRole } from "./engine/rules.ts";
export const key = "melslot.v1";
// Only literal booleans may enable options in imported JSON.
const enabled = (v: unknown) => v === true;
const unmuted = (v: unknown) => v !== false;
const fallback = key + ".backup";
const uint = (n: unknown): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
function centers(ids: unknown) {
  return (
    Array.isArray(ids) &&
    ids.length === 3 &&
    ids.every((n) => uint(n) && n < symbols.length)
  );
}
function order(ids: unknown) {
  return (
    Array.isArray(ids) &&
    new Set(ids).size === ids.length &&
    ids.every((n) => uint(n) && n < 3)
  );
}
const small = (v: unknown, limit: number) => uint(v) && v < limit;
const record = (value: unknown) =>
  !!value && typeof value === "object" && !Array.isArray(value);
function validCue(cue?: GameState["cue"]) {
  return (
    !cue ||
    (["drum", "guitar", "duo"].includes(cue.track) &&
      [1, 2, 3].includes(cue.left) &&
      ["", "cz", "high"].includes(cue.prize))
  );
}
function validHold(hold?: Hold | null) {
  return (
    !hold ||
    ([1, 2].includes(hold.left) &&
      [-1, 0, 1, 2, 3].includes(hold.part) &&
      ["", "bonus", "double", "blue", "episode"].includes(hold.prize))
  );
}
function validStamp(n: unknown) {
  return n == null || small(n, 12);
}
function validRoll(roll: Spin) {
  const { points, rush } = roll;
  return (
    (roll.setting === undefined ||
      (typeof roll.forced === "boolean" &&
        [0, 3].includes(roll.betCost) &&
        uint(roll.setting) &&
        roll.setting >= 1 &&
        roll.setting <= 6)) &&
    (roll.afterFinale == null || typeof roll.afterFinale === "boolean") &&
    (roll.lock == null || [1, 2, 3].includes(roll.lock)) &&
    (roll.boost == null ||
      ([20, 25, 30, 35].includes(roll.boost) &&
        typeof roll.secret === "boolean")) &&
    (roll.reverse == null || typeof roll.reverse === "boolean") &&
    (roll.common == null ||
      (typeof roll.common === "boolean" && roll.role === "bell")) &&
    validCue(roll.cue) &&
    validStamp(roll.stamps) &&
    (!points ||
      ([5, 10, 30, 100, 300].includes(points.gain) &&
        Array.isArray(points.gifts) &&
        points.gifts.length <= 3 &&
        points.gifts.every((n) => small(n, 5)))) &&
    (!rush ||
      (record(rush) &&
        validHold(rush.hold) &&
        (rush.consume == null || small(rush.consume, 4)))) &&
    (roll.event == null ||
      [
        "",
        "pass",
        "at",
        "extra",
        "high",
        "cz",
        "top",
        "hold",
        "prelude",
        "legend",
        "finale",
        "stamp",
        "boost",
        "premium",
        "bonus",
        "double",
        "episode",
        "blue",
      ].includes(roll.event)) &&
    (roll.track == null || ["drum", "guitar"].includes(roll.track))
  );
}
function decode(raw: string | null) {
  if (!raw) throw Error("missing save");
  return normalize(JSON.parse(raw));
}
function normalize(saved: Snapshot): Snapshot {
  if (!saved?.s || !uint(saved.s.coins) || !uint(saved.s.games))
    throw Error("missing state");
  const s = initial();
  // Only restore state fields the game actually understands. User text stays
  // out of markup, including event labels from other devices.
  for (const name of Object.keys(s))
    if (Object.hasOwn(saved.s, name))
      Reflect.set(s, name, Reflect.get(saved.s, name));
  s.meters = sanitizeMeters(saved.s.meters);
  s.movies = library(saved.s);
  s.scores = validScores(saved.s.scores);
  s.timing = timingRange(saved.s.timing);
  s.mirror = enabled(s.mirror);
  if (![0.75, 1, 1.25, 1.5, 2].includes(s.scrollRate)) s.scrollRate = 1;
  if (!validLegend(s)) throw Error("invalid legend");
  if (!validLive(s)) s.live = null;
  if (
    !Array.isArray(s.lives) ||
    s.lives.length > 10 ||
    !s.lives.every(validSummary)
  )
    s.lives = [];
  s.retry = enabled(s.retry);
  s.upperTicket = enabled(s.upperTicket);
  if (
    ![250, 400, 600, 750, 850, null].includes(s.ceiling) ||
    !small(s.boost, 36)
  )
    throw Error("invalid zone");
  if (small(saved.s.read, 9)) s.read = saved.s.read;
  s.started = saved.s.started;
  if (!validCue(s.cue) || !validStamp(s.stamps) || !validHold(s.hold))
    throw Error("invalid phase data");
  if (
    !Array.isArray(s.skills) ||
    s.skills.length !== 4 ||
    !s.skills.every((n) => small(n, 3))
  )
    throw Error("invalid lamps");
  if (
    !["", "intro", "main", "st"].includes(s.phase) ||
    ![
      "",
      "opening",
      "premium",
      "bonus",
      "double",
      "episode",
      "blue",
      "legend",
    ].includes(s.bonusType)
  )
    throw Error("invalid bonus");
  if (typeof s.message !== "string") s.message = "";
  if (typeof s.lastClip !== "string") s.lastClip = "";
  for (const name of [
    "returning",
    "common",
    "secret",
    "replay",
    "high",
    "passed",
    "upper",
    "doubleNext",
    "rhythm",
  ] as const)
    if (typeof s[name] !== "boolean") throw Error("invalid switch");
  for (const name of [
    "coins",
    "loan",
    "games",
    "hits",
    "at",
    "cz",
    "left",
    "since",
    "pay",
    "points",
    "chain",
    "totalIn",
    "totalOut",
    "top",
    "extra",
    "legends",
    "forced",
    "best",
    "earned",
    "resume",
  ] as const)
    if (!uint(s[name])) throw Error(name);
  if (
    !["normal", "cz", "rush", "bonus", "extra", "legend"].includes(s.mode) ||
    !centers(s.centers) ||
    (debugBuild && (!uint(s.setting) || s.setting < 1 || s.setting > 6))
  )
    throw Error("invalid cabinet");
  if (typeof s.bet !== "boolean" || (s.bet && (s.replay || s.spin || s.attack)))
    throw Error("invalid bet");
  for (const option of ["manualBet", "vibrate"] as const)
    s[option] = enabled(s[option]);
  if (!["all", "major", "off"].includes(s.moviesMode)) s.moviesMode = "all";
  if (s.subtitles !== "off") s.subtitles = "on";
  if (s.signal !== "early" && s.signal !== "win") s.signal = "normal";
  if (!isAtTrack(s.setlist)) s.setlist = "auto";
  if (s.attack && (!validAttack(s.attack) || s.mode !== "bonus" || s.spin))
    throw Error("invalid attack");
  if (s.spin) {
    if (s.spin.attack && !validAttack(s.spin.attack))
      throw Error("invalid solo");
    const { role, stopped, nav } = s.spin;
    if (
      !validRoll(s.spin) ||
      !validLegendRoll(s) ||
      typeof role !== "string" ||
      !Object.hasOwn(roles, role) ||
      !centers(s.spin.centers) ||
      !order(stopped) ||
      stopped.length >= 3 ||
      (nav && (!order(nav) || nav.length !== 3))
    )
      throw Error("invalid spin");
  }
  if (!debugBuild) lockCabinet(s);
  // Upgrade saves from the original single-phase RUSH.
  if (s.mode === "rush" && !s.phase) s.phase = s.left <= 20 ? "intro" : "main";
  if (s.mode === "bonus" && !s.phase) {
    s.phase = "main";
    s.resume = 50;
    s.bonusType = "bonus";
  }
  if (
    !Array.isArray(s.graph) ||
    !s.graph.length ||
    s.graph.length > 201 ||
    !s.graph.every(Number.isSafeInteger)
  )
    s.graph = [s.coins - 500 - s.loan];
  if (
    !Array.isArray(s.history) ||
    s.history.length > 30 ||
    s.history.some(
      (h) =>
        !h ||
        typeof h.label !== "string" ||
        !uint(h.g) ||
        !Number.isSafeInteger(h.diff),
    )
  )
    s.history = [];
  if (
    s.message === "共通ベル" ||
    Object.values(roles).some((r) => r[0] === s.message)
  )
    s.message = "";
  if (!isRole(s.lastRole)) s.lastRole = "";
  restoreReels(s, !Object.hasOwn(saved.s, "lastRole"));
  if (!["drum", "guitar"].includes(s.track)) s.track = "drum";
  if (!record(s.records)) s.records = {};
  for (const instrument of ["drum", "guitar"] as const) {
    if (
      !(["combo", "best", "great", "perfect", "good"] as const).every((k) =>
        uint(s.records[instrument]?.[k]),
      )
    )
      delete s.records[instrument];
  }
  if (!uint(s.started) || s.started > Date.now()) s.started = 0;
  const levels: Partial<Levels> = {};
  for (const k of ["fx", "music"] as const) {
    const v = saved.levels?.[k];
    if (uint(v) && v <= 100) levels[k] = v;
  }
  return {
    s,
    levels,
    sound: unmuted(saved.sound),
    fast: enabled(saved.fast),
    ...(debugBuild ? { debug: debugPreferences(saved) } : {}),
  };
}
export function restore(store: Pick<Storage, "getItem">) {
  const raw = store.getItem(key);
  if (!raw && !store.getItem(fallback)) return null;
  try {
    return decode(raw);
  } catch {
    const recovered = decode(store.getItem(fallback));
    return { ...recovered, recovered: true };
  }
}
export function persist(store: Pick<Storage, "setItem">, data: Snapshot) {
  const raw = JSON.stringify(data);
  // Store the current spin independently so a bad primary entry can't reroll it.
  store.setItem(key, raw);
  try {
    store.setItem(fallback, raw);
  } catch {
    /* The primary write succeeded. */
  }
}

export function writeTransfer(snapshot: Snapshot) {
  return JSON.stringify({ format: "melslot", version: 1, data: snapshot });
}
export function readTransfer(text: string) {
  const file = JSON.parse(text);
  if (file?.format !== "melslot" || file.version !== 1 || !record(file.data?.s))
    throw Error("invalid file");
  return normalize(file.data);
}
