import {
  drawTurn,
  mineLoads,
  openSky,
  skyFloor,
  stopTurn,
  validSky,
  type SkyAmount,
} from "./sky.ts";
import type { GameState, Random, Spin } from "./types.ts";

export type BonusAmount = SkyAmount;

export function startBlueAmount(s: GameState) {
  if (s.amount || s.amountResult) return;
  s.left = 0;
  s.amount = openSky();
}

export function startBlueTurn(s: GameState, spin: Spin, rng: Random) {
  if (!s.amount || spin.stopped.length) return;
  drawTurn(s.amount, spin.role, rng, s.skills?.levels);
}

export function stopBlueTurn(s: GameState, spin: Spin) {
  const a = s.amount;
  const count = spin.stopped.length;
  if (!a || !count) return;
  if (!stopTurn(a, spin.stopped[count - 1], count)) return;
  s.left = a.value;
  s.amountResult = { kind: "blue", value: a.value, last: 0 };
  s.amount = null;
}

/** An amount saved before STAR MINE cannot go on. It pays what it had shown,
    and never less than the zone does. */
export function restoreAmount(s: GameState) {
  const a = s.amount;
  if (!a) return;
  if (Object.hasOwn(a, "stock")) {
    // A second comeback in an old save may be pending before or after stop 3.
    if (!a.turn?.returns || a.games <= mineLoads + 1 || !validAmount(s)) return;
    if (s.spin) {
      a.turn.returns = false;
      return;
    }
  }
  if (!Number.isSafeInteger(a.value)) return;
  s.left = Math.max(skyFloor, a.value);
  s.amount = null;
  if (!s.spin) s.amountResult = { kind: "blue", value: s.left, last: 0 };
}

export function validAmount(s: GameState) {
  const a = s.amount;
  const result = s.amountResult;
  if (a == null && result == null) return true;
  if (s.mode !== "bonus" || s.judge || s.bonusType !== "blue") return false;
  if (result != null)
    return (
      a == null &&
      !s.spin &&
      result.kind === "blue" &&
      result.last === 0 &&
      Number.isSafeInteger(result.value) &&
      result.value >= skyFloor &&
      result.value % 10 === 0 &&
      s.left === result.value
    );
  return !!a && s.left === 0 && validSky(a);
}
