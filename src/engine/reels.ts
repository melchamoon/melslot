import type { GameState, ReelReveal, Role, Spin } from "./types.ts";
import { isBonus } from "./rules.ts";

// Physical order from the top of the guide (20) to the bottom (01).
// A downward movement brings the preceding index to the centre.
export const strips = [
  [6, 3, 8, 4, 1, 6, 0, 7, 0, 1, 6, 9, 7, 4, 1, 6, 5, 2, 4, 1],
  [6, 9, 7, 1, 8, 6, 1, 0, 1, 4, 6, 9, 5, 1, 4, 6, 1, 3, 1, 8],
  [1, 5, 7, 4, 6, 1, 0, 7, 0, 6, 1, 8, 7, 4, 6, 1, 3, 7, 4, 6],
];
export const stopCount = strips[0].length;
export const period = 750;
export const wrap = (n: number) => ((n % stopCount) + stopCount) % stopCount;
export const position = (s: GameState, i: number) => s.positions[i];
export const crossed = (role: Role | "") =>
  role === "double" || role === "episode";
export const rows = [-1, 0, 1];
export const symbolAt = (reel: number, center: number, row = 0) =>
  strips[reel][wrap(center + row)];
function aimSymbol(role: Role, i: number) {
  if (role === "melon") return 4;
  return role === "cherry" && i === 0 ? 5 : null;
}

// Row offsets within the three windows, in left to right order.
const top = [-1, -1, -1],
  middle = [0, 0, 0],
  bottom = [1, 1, 1];
const down = [-1, 0, 1],
  up = [1, 0, -1];
const lines = [top, middle, bottom, down, up];
export function winningRows(role: Role | "", common: boolean, i: number) {
  if (!role || role === "miss") return [];
  if (crossed(role)) return i === 1 ? [0] : [-1, 1];
  if (role === "melon" || common) return [down[i]];
  if (role === "bell") return [-1];
  if (role === "cherry") return i === 0 ? [1] : [];
  if (role === "middleCherry") return i === 0 ? [0] : [];
  if (role === "strong") return i === 0 ? [-1, 1] : [-1];
  return [0];
}
function falseWin(positions: number[]) {
  return lines.some((line) => {
    const [a, b, c] = line.map((r, i) => symbolAt(i, positions[i], r));
    return (
      (a === b && b === c) ||
      (a === 6 && b === 6 && c === 7) ||
      (line === middle && a === 1 && b === 4 && c === 5)
    );
  });
}
function wrongOrder(spin: Spin, i: number) {
  const { nav, stopped } = spin;
  return (
    !!nav && (nav[stopped.length] !== i || stopped.some((n, k) => nav[k] !== n))
  );
}
const windows = strips.map((row, i) =>
  row.map((_, p) => {
    const view = rows.map((r) => symbolAt(i, p, r));
    return {
      seven: view.includes(0) || view.includes(3),
      left: view.includes(2) || view.includes(4),
    };
  }),
);

// Preserve the actual stop timing for watermelon and the left BAR. The
// automatic game driver (no time argument) models perfect play.
const targets = {
  cherry: [16, 10, 5],
  melon: [14, 14, 2],
  chance: [15, 0, 2],
  strong: [16, 11, 3],
  middleCherry: [17, 12, 12],
};
function preciseStop(role: "melon" | "cherry", i: number, from: number) {
  const target = aimSymbol(role, i);
  if (target === null) return targets[role][i];
  const row = role === "melon" ? down[i] : 0;
  for (let slide = 0; slide <= 4; slide++) {
    const p = wrap(from - slide);
    if (symbolAt(i, p, row) === target) return p;
  }
  // Deliberately lose the payline. Never manufacture a different win.
  return role === "cherry" ? 15 : [10, 12, 11][i];
}
function stopIndex(s: GameState, spin: Spin, i: number, elapsed?: number) {
  const { role, stopped } = spin;
  const from =
    elapsed === undefined && role === "miss"
      ? strips[i].indexOf(spin.centers[i])
      : s.positions[i] - Math.floor(((elapsed ?? 0) * stopCount) / period);
  if (role === "strong" || role === "chance" || role === "middleCherry")
    return targets[role][i];
  if (role === "melon" || role === "cherry")
    return elapsed === undefined
      ? targets[role][i]
      : preciseStop(role, i, from);
  const mistake = wrongOrder(spin, i);
  const lose = role === "miss" || isBonus(role) || mistake;
  const hasSeven = stopped.some((n) => windows[n][s.positions[n]].seven);
  for (let slide = 0; slide < stopCount; slide++) {
    const p = wrap(from - slide);
    const window = windows[i][p];
    if ((i === 0 && window.left) || (hasSeven && window.seven)) continue;
    if (lose) {
      if (stopped.length === 2) {
        const candidate = s.positions.slice();
        candidate[i] = p;
        if (falseWin(candidate)) continue;
      }
    } else if (
      role === "replay"
        ? symbolAt(i, p) !== 6
        : symbolAt(i, p, spin.common ? down[i] : -1) !== 1
    )
      continue;
    return p;
  }
  throw Error("No legal stop for " + role);
}
function seat(s: GameState, i: number, p: number) {
  s.positions[i] = p;
  s.centers[i] = symbolAt(i, p);
  if (s.spin) s.spin.centers[i] = s.centers[i];
}
export function land(s: GameState, i: number, elapsed?: number) {
  if (s.spin) seat(s, i, stopIndex(s, s.spin, i, elapsed));
}

// Only the player's stopped line can pay or light up. A synthetic seven
// is a presentation on the next lever, never a second stop on this game.
export function completeReels(s: GameState, spin: Spin): Role {
  const { role, nav } = spin;
  if (isBonus(role)) return "miss";
  if (nav && spin.stopped.some((n, i) => n !== nav[i])) return "miss";
  if (role === "cherry" && symbolAt(0, s.positions[0], 1) !== 2) return "miss";
  if (
    role === "melon" &&
    down.some((r, i) => symbolAt(i, s.positions[i], r) !== 4)
  )
    return "miss";
  return role;
}

const revealStops: Record<ReelReveal, number[]> = {
  session: [7, 2, 12],
  red: [6, 7, 6],
  blue: [1, 17, 16],
  double: [7, 7, 7],
};
export function isReelReveal(value: unknown): value is ReelReveal {
  return typeof value === "string" && Object.hasOwn(revealStops, value);
}
export function revealPositions(reveal: ReelReveal) {
  return revealStops[reveal].slice();
}

// Queue one visual, never the prize itself. HOLD can pay the actual role
// and award a different bonus. The upper blue seven has a premium movie.
export function nextReveal(s: GameState, spin: Spin): ReelReveal | null {
  const role = isBonus(spin.event) ? spin.event : spin.role;
  if (isBonus(role))
    return crossed(role) ? "double" : role === "blue" ? "blue" : "red";
  if (spin.reverse || spin.event === "legend") return "session";
  switch (s.lastClip) {
    case "drum":
    case "guitar":
    case "duo":
    case "session":
    case "live":
    case "legend":
      return "session";
    default:
      return null;
  }
}

// The visible strip and the stop clock must start on the same cell.
// The player cannot accidentally replay the cue by restoring a spinning save.
export function beginReels(s: GameState) {
  if (!s.pendingReveal) return;
  s.positions = revealPositions(s.pendingReveal);
  s.centers = s.positions.map((p, i) => symbolAt(i, p));
  s.pendingReveal = null;
}
export const homePositions = [6, 0, 11];
export const homeCenters = () => homePositions.map((p, i) => symbolAt(i, p));

// Re-seat legacy saves without drawing, betting or recording a game.
export function restoreReels(s: GameState, legacy: boolean) {
  if (
    !legacy &&
    Array.isArray(s.positions) &&
    s.positions.length === 3 &&
    s.positions.every(
      (p, i) =>
        Number.isInteger(p) &&
        p >= 0 &&
        p < stopCount &&
        symbolAt(i, p) === s.centers[i],
    )
  )
    return;
  s.positions = homePositions.slice();
  s.centers = homeCenters();
  const spin = s.spin;
  if (!spin) return;
  const order = spin.stopped;
  spin.stopped = [];
  for (const i of order) {
    land(s, i);
    spin.stopped.push(i);
  }
}
