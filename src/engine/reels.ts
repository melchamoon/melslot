import type { Spin, GameState } from "./types.ts";
// Symbol indices follow rules.ts. The strip runs downwards, so the next
// symbol to cross the payline is the one preceding the current index.
export const strips = [
  [1, 2, 4, 5, 6, 1, 0, 0, 2, 1, 4, 5, 6, 1, 3, 4, 6, 2, 1, 7, 5],
  [3, 0, 1, 4, 6, 5, 1, 2, 6, 0, 0, 1, 7, 2, 6, 5, 1, 4, 2, 1, 5],
  [6, 1, 5, 4, 0, 0, 2, 2, 7, 1, 4, 6, 5, 1, 3, 2, 1, 6, 4, 5, 6],
];
export const period = 750;
export const wrap = (n: number) => ((n % 21) + 21) % 21;
export function navMiss(spin: Spin, i: number) {
  return !!spin.nav && spin.nav[spin.stopped.length] !== i;
}
function falseWin(centers: number[]) {
  return centers.every((v) => v === centers[0]) || centers.join() === "5,2,5";
}
export function position(s: GameState, i: number) {
  const last = s.positions?.[i];
  return strips[i][last] === s.centers[i]
    ? last
    : strips[i].indexOf(s.centers[i]);
}
export function land(s: GameState, i: number, elapsed: number) {
  const spin = s.spin;
  if (!spin) return;
  const strip = strips[i];
  if (
    spin.role === "double" ||
    spin.role === "episode" ||
    spin.role === "bonus"
  ) {
    // Offset the middle strip on a single red seven so only one row aligns.
    s.positions[i] =
      strip.findIndex((n, k) => n === 0 && strip[k + 1] === 0) +
      (spin.role === "bonus" && i === 1 ? 1 : 0);
    return;
  }
  const start = wrap(position(s, i) - Math.floor((elapsed * 21) / period));
  for (let slide = 0; slide < 21; slide++) {
    const index = wrap(start - slide);
    const symbol = strip[index];
    if (navMiss(spin, i)) {
      // A broken order pays one medal. Stop the offending reel away
      // from both the regular line and the common bell's diagonal.
      if (symbol === 1 || strip[wrap(index + i - 1)] === 1) continue;
      if (symbol === 5 || symbol === 2) continue;
      if (
        spin.stopped.length === 2 &&
        spin.stopped.every((n) => spin.centers[n] === symbol)
      )
        continue;
      spin.centers[i] = symbol;
    } else if (spin.common) {
      if (strip[wrap(index + i - 1)] !== 1) continue;
      spin.centers[i] = symbol;
    } else if (spin.role === "miss") {
      const centers = spin.centers.slice();
      centers[i] = symbol;
      if (
        spin.stopped.length === 2 &&
        (falseWin(centers) ||
          strips.every(
            (row, k) =>
              row[wrap((k === i ? index : s.positions[k]) + k - 1)] === 1,
          ))
      )
        continue;
      spin.centers[i] = symbol;
    } else if (symbol !== spin.centers[i]) continue;
    s.positions[i] = index;
    return;
  }
}
