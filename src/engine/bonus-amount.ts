import type { GameState, Random, Spin } from "./types.ts";

type Hits = [number, number, number, number];
export type BonusAmount = {
  kind: "blue";
  minimum: number;
  value: number;
  hits: Hits;
  // 1 after the lever, 2/3/4 after each accepted stop. Never draw on a stop.
  step: number;
  done: boolean;
};

export const blueLimit = 300;
export function startBlueAmount(s: GameState) {
  if (s.amount || s.amountResult) return;
  s.left = 0;
  s.amount = {
    kind: "blue",
    minimum: 100,
    value: 0,
    hits: [0, 0, 0, 0],
    step: 0,
    done: false,
  };
}

function complete(s: GameState, amount: BonusAmount) {
  s.left = amount.value;
  s.amountResult = { kind: "blue", value: s.left, last: amount.hits[3] };
  s.amount = null;
}

function blueEnd(start: number, spin: Spin) {
  if (start < blueLimit) return false;
  return spin.role === "miss" || (spin.role === "bell" && !spin.common);
}

function pick(rng: Random) {
  return Math.min(50, (1 + Math.floor(rng() * 10)) * 5);
}

// Lock the extension against the INTERNAL role before adding the lever
// increment. Passing 300 on this lever only affects the following game.
export function startBlueTurn(s: GameState, spin: Spin, rng: Random) {
  const a = s.amount;
  if (a?.kind !== "blue" || spin.stopped.length || (a.step && a.step !== 4))
    return;
  a.done = blueEnd(a.value, spin);
  a.hits = [pick(rng), pick(rng), pick(rng), pick(rng)];
  a.value += a.hits[0];
  a.step = 1;
}

export function stopBlueTurn(s: GameState, spin: Spin) {
  const a = s.amount;
  if (
    a?.kind !== "blue" ||
    a.step !== spin.stopped.length ||
    !a.step ||
    a.step >= 4
  )
    return;
  a.value += a.hits[a.step++];
  if (a.step === 4 && a.done) complete(s, a);
}

function validHit(v: number) {
  return Number.isInteger(v) && v >= 5 && v <= 50 && v % 5 === 0;
}

function validBlue(a: BonusAmount, s: GameState) {
  if (a.minimum !== 100 || !Array.isArray(a.hits) || a.hits.length !== 4)
    return false;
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
    a.done === (spin ? blueEnd(before, spin) : false)
  );
}

export function validAmount(s: GameState) {
  const a = s.amount;
  const result = s.amountResult;
  if (a == null && result == null) return true;
  if (s.mode !== "bonus" || s.attack || s.judge) return false;
  if (result != null)
    return (
      a == null &&
      !s.spin &&
      result.kind === s.bonusType &&
      s.left === result.value &&
      Number.isSafeInteger(result.value) &&
      result.kind === "blue" &&
      result.last !== undefined &&
      validHit(result.last) &&
      result.value - result.last >= blueLimit + 15 &&
      result.value % 5 === 0
    );
  return (
    !!a &&
    s.left === 0 &&
    a.kind === "blue" &&
    s.bonusType === "blue" &&
    Number.isSafeInteger(a.value) &&
    validBlue(a, s)
  );
}
