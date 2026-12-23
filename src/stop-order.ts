import type { Spin } from "./engine/types.ts";

const leftToRight = [0, 1, 2];

export function remainingReels(spin: Spin, order: readonly number[]) {
  return order.filter((index) => !spin.stopped.includes(index));
}

export function nextReel(spin: Spin): number | undefined {
  return remainingReels(spin, spin.nav ?? leftToRight)[0];
}
