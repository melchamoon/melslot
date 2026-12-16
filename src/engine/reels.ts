import type { GameState, JudgeKind, Role, Spin } from "./types.ts";
import { alignsReels } from "./verdict.ts";
import { enteringStory } from "./hold-story.ts";

// Physical order from the top of the guide (20) to the bottom (01).
// A downward movement brings the preceding index to the centre.
export const strips = [
  [6, 3, 8, 4, 1, 6, 0, 7, 0, 1, 6, 9, 7, 4, 1, 6, 5, 2, 4, 1],
  [6, 9, 7, 1, 8, 6, 1, 0, 1, 4, 6, 9, 5, 1, 4, 6, 1, 3, 1, 8],
  [1, 5, 7, 4, 6, 1, 0, 7, 0, 6, 1, 8, 7, 4, 6, 1, 3, 7, 4, 6],
];
export const stopCount = strips[0].length;
export const period = 750;
export const reelSteps = (elapsed: number) => (elapsed * stopCount) / period;
// Only aligned positions at or ahead of the sampled phase can be reached.
export const nextAlignedStep = (steps: number) => Math.ceil(steps);
export const wrap = (n: number) => ((n % stopCount) + stopCount) % stopCount;
export const position = (s: GameState, i: number) => s.positions[i];
type Line = Role | JudgeKind | "";
const crossed = (role: Line) => role === "double";
export const rows = [-1, 0, 1];
export const symbolAt = (reel: number, center: number, row = 0) =>
  strips[reel][wrap(center + row)];
// Row offsets within the three windows, in left to right order.
const top = [-1, -1, -1],
  middle = [0, 0, 0],
  bottom = [1, 1, 1];
const down = [-1, 0, 1],
  up = [1, 0, -1];
const lines = [top, middle, bottom, down, up];
export function winningRows(role: Line, common: boolean, i: number) {
  if (!role || role === "miss") return [];
  if (crossed(role)) return i === 1 ? [0] : [-1, 1];
  if (role === "melon" || (role === "bell" && common)) return [down[i]];
  if (role === "bell") return [-1];
  if (role === "cherry") return i === 0 ? [1] : [];
  if (role === "middleCherry") return i === 0 ? [0] : [];
  if (role === "strong") return [-1];
  return [0];
}

export function leftVictoryRole(role: Role) {
  return role === "melon" || role === "cherry" || role === "middleCherry";
}

export function leftVictory(s: GameState, spin: Spin) {
  const { role, rush, stopped } = spin;
  const hold = rush?.hold;
  return (
    hold?.guaranteed &&
    hold.left === hold.total &&
    leftVictoryRole(role) &&
    stopped.includes(0) &&
    symbolAt(0, s.positions[0], winningRows(role, false, 0)[0]) ===
      (role === "melon" ? 4 : 2)
  );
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
      view,
      seven: view.includes(0) || view.includes(3),
      left: view.includes(2) || view.includes(4),
    };
  }),
);

// A clean miss and an ambiguous board are different. An ambiguous board
// cannot be used even for a missed aim or an incorrect stop order.
type Payline = Role | "common";
function visibleLine(positions: number[]): Payline | null {
  const left = windows[0][positions[0]].view;
  const center = windows[1][positions[1]].view;
  const right = windows[2][positions[2]].view;
  if (left[0] === 2) return null;
  let found: Payline =
    left[2] === 2 ? "cherry" : left[1] === 2 ? "middleCherry" : "miss";
  for (const line of lines) {
    const a = left[1 + line[0]];
    const b = center[1 + line[1]];
    const c = right[1 + line[2]];
    if (a === b && b === c) {
      if (found !== "miss") return null;
      if (a === 1 && line === top) found = "bell";
      else if (a === 1 && line === down) found = "common";
      else if (a === 6 && line === middle) found = "replay";
      else if (a === 4 && line === down) found = "melon";
      else return null;
    } else if (a === 6 && b === 6 && c === 7) {
      if (found !== "miss") return null;
      if (line === top) found = "strong";
      else if (line === middle) found = "chance";
      else return null;
    } else if (line === middle && a === 1 && b === 4 && c === 5) return null;
  }
  return found;
}

function drawnLine(spin: Spin): Payline {
  if (spin.role === "premium") return "miss";
  return spin.role === "bell" && spin.common ? "common" : spin.role;
}

// Preserve the actual stop timing for watermelon and the left BAR. The
// automatic game driver (no time argument) models perfect play.
export const strongPositions: [number, number, number] = [11, 11, 3];
const missedMelon = [10, 12, 10];
const missedCherryLeft = 15;
const targets = {
  cherry: [16, 10, 5],
  melon: [14, 14, 2],
  chance: [15, 0, 2],
  strong: strongPositions,
  middleCherry: [17, 12, 12],
};
function preciseStop(role: "melon" | "cherry", i: number, from: number) {
  const target = role === "melon" ? 4 : 5;
  const row = role === "melon" ? down[i] : 0;
  for (let slide = 0; slide <= 4; slide++) {
    const p = wrap(from - slide);
    if (symbolAt(i, p, row) === target) return p;
  }
  // Each miss must mix with every reachable hit and miss on the other
  // reels. At 11 the right window shows a bell above a session symbol.
  return role === "cherry" ? missedCherryLeft : missedMelon[i];
}
function preferredStop(
  role: Role,
  i: number,
  from: number,
  automatic: boolean,
) {
  if (role === "strong" || role === "chance" || role === "middleCherry")
    return targets[role][i];
  if (role === "cherry" || role === "melon") {
    if (automatic) return targets[role][i];
    if (role === "melon" || i === 0) return preciseStop(role, i, from);
  }
  return from;
}
function leavesCherryAim(board: number[], reel: number, pos: number) {
  board[reel] = pos;
  board[0] = targets.cherry[0];
  if (visibleLine(board) !== "cherry") return false;
  board[0] = missedCherryLeft;
  return visibleLine(board) === "miss";
}
function stopIndex(s: GameState, spin: Spin, i: number, elapsed?: number) {
  const { role, stopped } = spin;
  const from =
    elapsed === undefined && role === "miss"
      ? strips[i].indexOf(spin.centers[i])
      : s.positions[i] - nextAlignedStep(reelSteps(elapsed ?? 0));
  const first = preferredStop(role, i, from, elapsed === undefined);
  const candidate = stopped.length === 2 ? s.positions.slice() : null;
  // If the left reel will stop last, keep both outcomes of the BAR aim legal.
  const pendingCherry =
    role === "cherry" && i !== 0 && stopped.length === 1 && stopped[0] !== 0
      ? s.positions.slice()
      : null;
  let expected = wrongOrder(spin, i) ? "miss" : drawnLine(spin);
  if (candidate) {
    candidate[i] = first;
    // A missed timing can never be rescued by the conflict filter.
    if (
      role === "melon" &&
      down.some((r, n) => symbolAt(n, candidate[n], r) !== 4)
    )
      expected = "miss";
    if (role === "cherry" && symbolAt(0, candidate[0], 1) !== 2)
      expected = "miss";
  }
  const hasSeven = stopped.some((n) => windows[n][s.positions[n]].seven);
  for (let slide = 0; slide < stopCount; slide++) {
    const p = wrap(first - slide);
    const window = windows[i][p];
    if (hasSeven && window.seven) continue;
    if (
      i === 0 &&
      window.left &&
      role !== "melon" &&
      role !== "cherry" &&
      role !== "middleCherry"
    )
      continue;
    if (expected === "replay" && symbolAt(i, p) !== 6) continue;
    if (
      (expected === "bell" || expected === "common") &&
      symbolAt(i, p, expected === "common" ? down[i] : -1) !== 1
    )
      continue;
    if (candidate) {
      candidate[i] = p;
      if (visibleLine(candidate) !== expected) continue;
    }
    if (pendingCherry && !leavesCherryAim(pendingCherry, i, p)) continue;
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

// The DUAL DRIVE role uses the next lever’s award art. It does not change
// the player’s stopped symbols or grant a second line payout.
export function completeReels(s: GameState, spin: Spin): Role {
  const { role, nav } = spin;
  if (nav && spin.stopped.some((n, i) => n !== nav[i])) return "miss";
  if (role === "premium" || visibleLine(s.positions) !== drawnLine(spin))
    return "miss";
  return role;
}

export function revealDistance(from: number, to: number) {
  // Normal spin moves the strip down. For the reverse spin, travel upward
  // through a whole strip before aligning the destination, even next door.
  return stopCount + wrap(to - from);
}
export function revealPositions() {
  // Both outer session symbols sit between red sevens. They do not pay.
  return [7, 2, 7];
}
// Presentation only. These are physical centre indices in the existing
// strips, not an extra paying line. The 7s flanking each session symbol
// form the two diagonals through the middle reel's single red 7.
export function sevenPositions(kind: JudgeKind) {
  if (kind === "double") return [7, 7, 7];
  if (kind === "blue") return [1, 17, 16];
  return [6, 7, 6];
}

// A CZ or bonus win and the first ST story lever share the same line.
// The stop clock starts from those session symbols even after a reload.
export function beginReels(s: GameState) {
  const verdict = s.verdict;
  const story = enteringStory(s);
  s.verdict = null;
  if (alignsReels(verdict) || story) {
    s.positions = revealPositions();
    s.centers = s.positions.map((p, i) => symbolAt(i, p));
  }
  return verdict;
}
export const homePositions = [6, 0, 10];
export const homeCenters = () => homePositions.map((p, i) => symbolAt(i, p));

function restoreStopped(s: GameState) {
  const { spin, lastRole } = s;
  // This role has fixed stops. Recover only those already played so
  // missing or mismatched saved positions cannot expose a second line.
  if ((spin?.role ?? lastRole) === "middleCherry") {
    for (const i of spin?.stopped ?? [0, 1, 2])
      seat(s, i, targets.middleCherry[i]);
  }
}

// Re-seat invalid reel positions without drawing, betting or recording a game.
export function restoreReels(s: GameState) {
  if (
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
    return restoreStopped(s);
  s.positions = homePositions.slice();
  s.centers = homeCenters();
  const spin = s.spin;
  if (!spin) return restoreStopped(s);
  const order = spin.stopped;
  spin.stopped = [];
  for (const i of order) {
    land(s, i);
    spin.stopped.push(i);
  }
}
