import type { GameState, Spin } from "./engine/types.ts";

const leftToRight = [0, 1, 2];

export function driveHidesOrder(s: GameState) {
  return s.mode === "legend" || s.bonusNotice?.kind === "legend";
}

export function hidesOrder(s: GameState) {
  return !!s.amount || driveHidesOrder(s);
}

export function remainingReels(spin: Spin, order: number[]) {
  return order.filter((index) => !spin.stopped.includes(index));
}

export function nextReel(spin: Spin, state?: GameState): number | undefined {
  const order = state && driveHidesOrder(state) ? null : spin.nav;
  return remainingReels(spin, order ?? leftToRight)[0];
}
