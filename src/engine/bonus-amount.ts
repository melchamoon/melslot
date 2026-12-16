import type { GameState, Random, Role, Spin } from "./types.ts";

export type BonusAmount = {
  kind: "blue";
  value: number;
  games: number;
  gain: number;
};

export const blueGuarantee = 6;
const blueMaxGain = 500;
const rareGains = [100, 200, 300, blueMaxGain];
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
  if (roll < 0.1) return 100;
  if (role === "strong" || role === "middleCherry") {
    if (roll < 0.67) return 200;
    return roll < 0.95 ? 300 : blueMaxGain;
  }
  return roll < 0.85 ? 200 : 300;
}

function complete(s: GameState, value: number) {
  s.left = value;
  s.amountResult = { kind: "blue", value, last: 0 };
  s.amount = null;
}

export function startBlueTurn(s: GameState, spin: Spin, rng: Random) {
  const a = s.amount;
  if (!a || spin.stopped.length) return;
  a.gain = blueEnds(a.games, spin.role) ? 0 : reward(spin.role, rng);
}

export function stopBlueTurn(s: GameState, spin: Spin) {
  const a = s.amount;
  if (!a || spin.stopped.length !== 3) return;
  if (a.gain === 0) complete(s, a.value);
  else {
    a.value += a.gain;
    a.games++;
  }
}

function validSky(a: BonusAmount, spin: Spin | null) {
  const { games, value, gain } = a;
  if (
    !Number.isSafeInteger(games) ||
    games < 0 ||
    value % 50 !== 0 ||
    value < games * 50 ||
    value > games * blueMaxGain
  )
    return false;
  if (!spin)
    return (
      gain === 0 ||
      (games > 0 && gain <= value && (gain === 50 || rareGains.includes(gain)))
    );
  const { role } = spin;
  if (blueEnds(games, role)) return gain === 0;
  if (role === "miss" || role === "bell") return gain === 50;
  if (role === "replay") return gain === 50 || gain === 100;
  if (gain === blueMaxGain && role !== "strong" && role !== "middleCherry")
    return false;
  return rareGains.includes(gain);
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
      result.last === 0 &&
      result.value >= blueGuarantee * 50 &&
      result.value % 50 === 0
    );
  return (
    !!a &&
    s.left === 0 &&
    a.kind === "blue" &&
    s.bonusType === "blue" &&
    Number.isSafeInteger(a.value) &&
    validSky(a, s.spin)
  );
}
