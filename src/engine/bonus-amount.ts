import type { GameState, Random, Role, Spin } from "./types.ts";

type Hits = [number, number, number, number];
type LegacyAmount = {
  kind: "blue";
  value: number;
  hits: Hits;
  // 1 after the lever, 2/3/4 after each accepted stop. Never draw on a stop.
  step: number;
  done: boolean;
};

type SkyAmount = {
  kind: "blue";
  value: number;
  games: number;
  gain: number;
};

export type BonusAmount = LegacyAmount | SkyAmount;

export const blueGuarantee = 6;
const legacyLimit = 300;
export function startBlueAmount(s: GameState) {
  if (s.amount || s.amountResult) return;
  s.left = 0;
  s.amount = {
    kind: "blue",
    value: 0,
    games: 0,
    gain: 0,
  };
}

export function blueEnds(games: number, role: Role) {
  return games >= blueGuarantee && (role === "miss" || role === "bell");
}

function reward(role: Role, rng: Random) {
  if (role === "miss" || role === "bell") return 50;
  const roll = rng();
  if (role === "replay") return roll < 0.5 ? 50 : 100;
  const strong = role === "strong" || role === "middleCherry";
  // 100/200/300: rare 10/75/15%, strong rare 10/55/35%.
  return roll < 0.1 ? 100 : roll < (strong ? 0.65 : 0.85) ? 200 : 300;
}

function complete(s: GameState, value: number, last: number) {
  s.left = value;
  s.amountResult = { kind: "blue", value, last };
  s.amount = null;
}

// Finish any active amount round from an older save under its saved rules.
function legacyEnd(start: number, spin: Spin) {
  return (
    start >= legacyLimit &&
    (spin.role === "miss" || (spin.role === "bell" && !spin.common))
  );
}

function pick(rng: Random) {
  return Math.min(50, (1 + Math.floor(rng() * 10)) * 5);
}

export function startBlueTurn(s: GameState, spin: Spin, rng: Random) {
  const a = s.amount;
  if (!a || spin.stopped.length) return;
  if ("games" in a) {
    a.gain = blueEnds(a.games, spin.role) ? 0 : reward(spin.role, rng);
  } else if (!a.step || a.step === 4) {
    a.done = legacyEnd(a.value, spin);
    a.hits = [pick(rng), pick(rng), pick(rng), pick(rng)];
    a.value += a.hits[0];
    a.step = 1;
  }
}

export function stopBlueTurn(s: GameState, spin: Spin) {
  const a = s.amount;
  if (!a) return;
  if ("games" in a) {
    if (spin.stopped.length !== 3) return;
    if (a.gain === 0) complete(s, a.value, 0);
    else {
      a.value += a.gain;
      a.games++;
    }
  } else if (a.step === spin.stopped.length && a.step > 0 && a.step < 4) {
    a.value += a.hits[a.step++];
    if (a.step === 4 && a.done) complete(s, a.value, a.hits[3]);
  }
}

function validSky(a: SkyAmount, spin: Spin | null) {
  const { games, value, gain } = a;
  if (
    !Number.isSafeInteger(games) ||
    games < 0 ||
    value % 50 !== 0 ||
    value < games * 50 ||
    value > games * 300
  )
    return false;
  if (!spin)
    return (
      gain === 0 ||
      (games > 0 && gain <= value && [50, 100, 200, 300].includes(gain))
    );
  if (blueEnds(games, spin.role)) return gain === 0;
  if (spin.role === "miss" || spin.role === "bell") return gain === 50;
  if (spin.role === "replay") return gain === 50 || gain === 100;
  return [100, 200, 300].includes(gain);
}

function validHit(v: number) {
  return Number.isInteger(v) && v >= 5 && v <= 50 && v % 5 === 0;
}

function validLegacy(a: LegacyAmount, s: GameState) {
  if (!Array.isArray(a.hits) || a.hits.length !== 4) return false;
  const { spin } = s;
  // Production removes a pending debug draw and preserves its bet.
  // Only this neutral state can start a fresh turn with no prior hits.
  if (a.step === 0)
    return (
      !spin &&
      (s.bet || s.replay) &&
      typeof a.done === "boolean" &&
      !a.done &&
      a.value >= 0 &&
      a.value % 5 === 0 &&
      a.hits.every((n) => n === 0)
    );
  if (
    a.step !== (spin ? 1 + spin.stopped.length : 4) ||
    !a.hits.every(validHit)
  )
    return false;
  const added = a.hits.slice(0, a.step).reduce((sum, v) => sum + v, 0);
  const before = a.value - added;
  return (
    (before === 0 || before >= 20) &&
    before % 5 === 0 &&
    a.done === (spin ? legacyEnd(before, spin) : false)
  );
}

export function validAmount(s: GameState) {
  const a = s.amount;
  const result = s.amountResult;
  if (a == null && result == null) return true;
  if (s.mode !== "bonus" || s.judge) return false;
  if (result != null)
    return (
      a == null &&
      !s.spin &&
      result.kind === s.bonusType &&
      s.left === result.value &&
      Number.isSafeInteger(result.value) &&
      result.kind === "blue" &&
      result.last !== undefined &&
      (result.last === 0
        ? result.value >= blueGuarantee * 50 && result.value % 50 === 0
        : validHit(result.last) &&
          result.value - result.last >= legacyLimit + 15 &&
          result.value % 5 === 0)
    );
  return (
    !!a &&
    s.left === 0 &&
    a.kind === "blue" &&
    s.bonusType === "blue" &&
    Number.isSafeInteger(a.value) &&
    ("games" in a ? validSky(a, s.spin) : validLegacy(a, s))
  );
}
