import { validAttack } from "./attack.js";
import { library } from "./collection.js";
import { initial, flags, roles } from "./game.js";
export const key = "melslot.v1";
const fallback = key + ".backup";
const uint = (n) => Number.isSafeInteger(n) && n >= 0;
function centers(ids) {
  return (
    Array.isArray(ids) && ids.length === 3 && ids.every((n) => uint(n) && n < 8)
  );
}
function order(ids) {
  return (
    Array.isArray(ids) &&
    new Set(ids).size === ids.length &&
    ids.every((n) => uint(n) && n < 3)
  );
}
function decode(raw) {
  const saved = JSON.parse(raw);
  if (!saved?.s || !uint(saved.s.coins) || !uint(saved.s.games))
    throw Error("missing state");
  const s = { ...initial(), ...saved.s, movies: library(saved.s) };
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
  ])
    if (!uint(s[name])) throw Error(name);
  if (
    !["normal", "cz", "rush", "bonus", "extra"].includes(s.mode) ||
    !centers(s.centers) ||
    !uint(s.setting) ||
    s.setting < 1 ||
    s.setting > 6
  )
    throw Error("invalid cabinet");
  if (typeof s.bet !== "boolean" || (s.bet && (s.replay || s.spin || s.attack)))
    throw Error("invalid bet");
  for (const option of ["manualBet", "vibrate"]) s[option] = s[option] === true;
  if (!["never", "cz", "at", "bonus", "premium"].includes(s.autoPause))
    s.autoPause = "never";
  if (!["all", "major", "off"].includes(s.moviesMode)) s.moviesMode = "all";
  if (s.attack && (!validAttack(s.attack) || s.mode !== "bonus" || s.spin))
    throw Error("invalid attack");
  if (s.spin) {
    if (s.spin.attack && !validAttack(s.spin.attack))
      throw Error("invalid solo");
    const { role, stopped, nav } = s.spin;
    if (
      !Object.hasOwn(roles, role) ||
      !centers(s.spin.centers) ||
      !order(stopped) ||
      stopped.length >= 3 ||
      (nav && (!order(nav) || nav.length !== 3))
    )
      throw Error("invalid spin");
  }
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
    !s.graph.every(Number.isSafeInteger)
  )
    s.graph = [s.coins - 500 - s.loan];
  if (
    !Array.isArray(s.history) ||
    s.history.some((h) => !h || typeof h.label !== "string")
  )
    s.history = [];
  if (!(
    Array.isArray(s.positions) &&
    s.positions.length === 3 &&
    s.positions.every((n) => uint(n) && n < 21)
  ))
    s.positions = initial().positions;
  if (!["drum", "guitar"].includes(s.track)) s.track = "drum";
  if (!s.records || typeof s.records !== "object") s.records = {};
  for (const instrument of ["drum", "guitar"]) {
    if (
      !["combo", "best", "great", "perfect", "good"].every((k) =>
        uint(s.records[instrument]?.[k]),
      )
    )
      delete s.records[instrument];
  }
  if (!uint(s.started) || s.started > Date.now()) s.started = 0;
  const levels = {};
  for (const k of ["fx", "voice", "music"])
    if (uint(saved.levels?.[k]) && saved.levels[k] <= 100)
      levels[k] = saved.levels[k];
  return {
    s,
    levels,
    sound: saved.sound !== false,
    fast: saved.fast === true,
    force: Object.hasOwn(flags, saved.force) ? saved.force : "",
  };
}
export function restore(store) {
  const raw = store.getItem(key);
  if (!raw && !store.getItem(fallback)) return null;
  try {
    return decode(raw);
  } catch {
    const recovered = decode(store.getItem(fallback));
    return { ...recovered, recovered: true };
  }
}
export function persist(store, data) {
  const raw = JSON.stringify(data);
  // Store the current spin independently so a bad primary entry can't reroll it.
  store.setItem(key, raw);
  try {
    store.setItem(fallback, raw);
  } catch {
    /* The primary write succeeded. */
  }
}
