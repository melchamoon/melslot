import type { GameState, Random, Role, Spin } from "./types.ts";

export type BonusAmount = {
  kind: "blue";
  value: number;
  games: number;
  gain: number;
};

export const blueGuarantee = 6;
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
