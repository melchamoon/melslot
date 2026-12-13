import { alignsReels } from "./verdict.ts";
import type { Meter, Meters, Spin, GameState } from "./types.ts";
// Counters use the setting and the actual wager from lever time, even if
// the player changes settings or refreshes before the last stop.
export function emptyMeter() {
  return {
    games: 0,
    spent: 0,
    paid: 0,
    normal: 0,
    normalSpent: 0,
    normalPaid: 0,
    forced: 0,
    nav: 0,
    mistakes: 0,
    bonusGames: 0,
    bonusSpent: 0,
    bonusPaid: 0,
    at: 0,
    hits: 0,
    judging: 0,
    cz: 0,
    high: 0,
    clearance: 0,
    highClear: 0,
    extraClear: 0,
    attempts: 0,
    highAttempts: 0,
    extraAttempts: 0,
    reverse: 0,
    common: 0,
    replay: 0,
    cherry: 0,
    middleCherry: 0,
    melon: 0,
    chance: 0,
    strong: 0,
    bell: 0,
    miss: 0,
    gold: 0,
    seven: 0,
    red: 0,
    double: 0,
    blue: 0,
    episode: 0,
    premium: 0,
    legend: 0,
  };
}
// A W allocation is one paid game without any reel stops. The lever
// books it once. PUSH only discloses the amount already awarded.
export function countPushRound(s: GameState, cost: number) {
  s.games++;
  const meter = (s.meters[s.setting] ??= emptyMeter());
  meter.games++;
  meter.spent += cost;
  meter.bonusGames++;
  meter.bonusSpent += cost;
  s.bonusProgress = { kind: "double", clip: "double", games: 1, paid: 0 };
}
export function beforeStop(s: GameState, spin: Spin) {
  const setting = spin.setting;
  // A save from before these counters existed can have a spin in progress.
  // Do not guess the cost or the setting of that already committed roll.
  if (!setting) return undefined;
  const r = (s.meters[setting] ??= emptyMeter());
  r.games++;
  r.spent += spin.betCost;
  if (spin.forced) r.forced++;
  if (spin.nav) {
    r.nav++;
    if (spin.nav.some((n, i) => n !== spin.stopped[i])) r.mistakes++;
  }
  const ordinary = s.mode === "normal" || s.mode === "cz";
  if (ordinary) {
    r.normal++;
    r.normalSpent += spin.betCost;
    if (spin.common) r.common++;
    const role = spin.role;
    if (
      role === "bonus" ||
      role === "double" ||
      role === "blue" ||
      role === "episode"
    )
      r.seven++;
    else r[role === "premium" ? "gold" : role]++;
  }
  if (s.mode === "bonus") {
    r.bonusGames++;
    r.bonusSpent += spin.betCost;
  }
  return {
    r,
    ordinary,
    mode: s.mode,
    high: s.high,
    extra: s.extra,
    cz: s.cz,
    at: s.at,
    hits: s.hits,
  };
}
export function afterStop(
  s: GameState,
  previous: ReturnType<typeof beforeStop>,
) {
  if (!previous) return;
  const { r, mode, ordinary, high, cz, at, hits } = previous;
  r.paid += s.pay;
  if (ordinary) {
    r.normalPaid += s.pay;
    if (alignsReels(s.verdict)) r.reverse++;
  }
  if (mode === "bonus") r.bonusPaid += s.pay;
  if (s.cz > cz) {
    r.cz++;
    if (s.high) r.high++;
  }
  if (s.at > at) r.at++;
  if (s.hits > hits) {
    r.hits++;
    if (s.judge?.step === "win") r.judging++;
    else {
      if (!s.bonusType || s.bonusType === "opening")
        throw new Error("Unexpected bonus type");
      r[s.bonusType === "bonus" ? "red" : s.bonusType]++;
    }
  }
  if (s.extra > previous.extra && s.upper) {
    // The ticket cleared the extra CZ on entry, without a CZ wager.
    r.extraAttempts++;
    r.extraClear++;
    return;
  }
  if (mode !== s.mode && (mode === "cz" || mode === "extra")) {
    // A forced switch to another mode interrupts the attempt.
    if (s.mode === "cz" || s.mode === "extra") return;
    const extra = mode === "extra";
    const clear = s.mode !== "normal";
    r[extra ? "extraAttempts" : high ? "highAttempts" : "attempts"]++;
    if (clear) r[extra ? "extraClear" : high ? "highClear" : "clearance"]++;
  }
}
const allCounters = emptyMeter();
const meterNames = Object.keys(allCounters).filter((key): key is keyof Meter =>
  Object.hasOwn(allCounters, key),
);
function isCounter(v: unknown) {
  return typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
}
export function sanitizeMeters(source: Meters | undefined) {
  const clean: Meters = {};
  for (let n = 1; n <= 6; n++) {
    const saved = source?.[n];
    if (!saved || typeof saved !== "object") continue;
    const item = Object.assign({ middleCherry: 0, judging: 0 }, saved);
    if (!meterNames.every((k) => isCounter(item[k]))) continue;
    if (
      item.spent > item.games * 3 ||
      item.paid > item.games * 15 ||
      item.forced > item.games ||
      item.normal + item.bonusGames > item.games
    )
      continue;
    if (
      item.normal !==
      item.bell +
        item.replay +
        item.cherry +
        item.middleCherry +
        item.melon +
        item.chance +
        item.strong +
        item.miss +
        item.gold +
        item.seven
    )
      continue;
    if (
      item.hits !==
      item.red +
        item.double +
        item.blue +
        item.episode +
        item.premium +
        item.judging +
        item.legend
    )
      continue;
    if (
      item.common > item.bell ||
      item.high > item.cz ||
      item.mistakes > item.nav ||
      item.clearance > item.attempts ||
      item.highClear > item.highAttempts ||
      item.extraClear > item.extraAttempts
    )
      continue;
    const entry = emptyMeter();
    for (const k of meterNames) entry[k] = item[k];
    clean[n] = entry;
  }
  return clean;
}
export function totalMeter(meters: Meters) {
  const out = emptyMeter();
  for (const row of Object.values(meters))
    for (const k of meterNames) out[k] += row[k];
  return out;
}
