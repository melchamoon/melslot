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
function melonAt(reel: number, center: number) {
  const index = wrap(center + down[reel]);
  // Only the lower red seven (No. 12) on the right strip substitutes for melon.
  return strips[reel][index] === 4 || (reel === 2 && index === 8);
}
export function winningRows(
  role: Line,
  common: boolean,
  i: number,
  positions?: number[],
) {
  if (!role || role === "miss") return [];
  if (crossed(role)) return i === 1 ? [0] : [-1, 1];
  if (role === "melon" || (role === "bell" && common)) return [down[i]];
  if (role === "bell") return [-1];
  if (role === "cherry") return i === 0 ? [1] : [];
  if (role === "middleCherry") return i === 0 ? [0] : [];
  if (role === "strong") {
    const line = positions ? strongLine(positions) : top;
    return line ? [line[i]] : [];
  }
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
function strongLine(positions: number[]) {
  return lines.find(
    (line) =>
      line !== middle &&
      line.every(
        (row, i) => symbolAt(i, positions[i], row) === (i === 2 ? 7 : 6),
      ),
  );
}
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
    const melon =
      line === down && a === 4 && b === 4 && melonAt(2, positions[2]);
    // The BARs are an optional figure accompanying the middle cherry.
    if (
      line === down &&
      a === 5 &&
      b === 5 &&
      c === 5 &&
      found === "middleCherry"
    )
      continue;
    if (melon || (a === b && b === c)) {
      if (found !== "miss") return null;
      if (a === 1 && line === top) found = "bell";
      else if (a === 1 && line === down) found = "common";
      else if (a === 6 && line === middle) found = "replay";
      else if (melon) found = "melon";
      else return null;
    } else if (a === 6 && b === 6 && c === 7) {
      if (line === middle) {
        if (found !== "miss") return null;
        found = "chance";
      } else {
        // A lower cherry may be visible with a strong session line.
        if (found !== "miss" && found !== "cherry") return null;
        found = "strong";
      }
    } else if (line === middle && a === 1 && b === 4 && c === 5) return null;
  }
  return found;
}

function drawnLine(spin: Spin): Payline {
  if (spin.role === "premium") return "miss";
  return spin.role === "bell" && spin.common ? "common" : spin.role;
}

const maxSlide = 4;
const reachable = Array.from({ length: stopCount }, (_phase, from) =>
  Array.from({ length: maxSlide + 1 }, (_, slide) => wrap(from - slide)),
);
const fullTravel = Array.from({ length: stopCount }, (_phase, from) =>
  Array.from({ length: stopCount }, (_, slide) => wrap(from - slide)),
);

function aimsAt(role: Payline, i: number, p: number) {
  if (role === "melon") return melonAt(i, p);
  if (role === "cherry" && i === 0) return symbolAt(i, p) === 5;
  if (role === "middleCherry")
    return symbolAt(i, p, down[i]) === 5 && (i !== 0 || symbolAt(i, p) === 2);
  return false;
}

function timedLine(role: Payline, board: number[]): Payline {
  if (role === "cherry" || role === "middleCherry")
    return aimsAt(role, 0, board[0]) ? role : "miss";
  if (role === "melon")
    return board.every((p, i) => aimsAt(role, i, p)) ? role : "miss";
  return role;
}

// A partial board is safe only if every possible next press can reach
// another safe board. The final board must display exactly the paid line
// (or a clean miss). Cache this small, finite search across games.
const timedBoards = new Map<string, Map<number, boolean>>();
const boardKey = (board: number[]) =>
  board.reduce((key, p) => key * (stopCount + 1) + p + 1, 0);

function safeBoard(role: Payline, nav: number[], board: number[]): boolean {
  const context = role + ":" + nav.join("");
  let cache = timedBoards.get(context);
  if (!cache) timedBoards.set(context, (cache = new Map()));
  const key = boardKey(board);
  const known = cache.get(key);
  if (known !== undefined) return known;
  let safe = true;
  if (!board.includes(-1)) safe = visibleLine(board) === timedLine(role, board);
  else {
    for (let i = 0; i < strips.length && safe; i++) {
      if (board[i] !== -1) continue;
      const followsNav = !nav.length || nav[0] === i;
      const nextRole = followsNav ? role : "miss";
      const nextNav = followsNav ? nav.slice(1) : [];
      const legal = strips[i].map((_, p) => {
        board[i] = p;
        return safeBoard(nextRole, nextNav, board);
      });
      board[i] = -1;
      safe = reachable.every((positions) => {
        const aim = positions.some((p) => aimsAt(nextRole, i, p));
        return positions.some(
          (p) => legal[p] && (!aim || aimsAt(nextRole, i, p)),
        );
      });
    }
  }
  cache.set(key, safe);
  return safe;
}

// The automatic game driver (no time argument) models perfect play and
// keeps the representative figures from the payout table when possible.
export const strongPositions: [number, number, number] = [11, 11, 3];
const targets: Partial<Record<Role, number[]>> = {
  cherry: [16, 10, 5],
  melon: [14, 14, 2],
  chance: [15, 0, 2],
  strong: strongPositions,
  middleCherry: [17, 12, 0],
};
function automaticOrigin(s: GameState, spin: Spin, i: number) {
  const { role } = spin;
  if (role === "miss") return strips[i].indexOf(spin.centers[i]);
  return targets[role]?.[i] ?? s.positions[i];
}

function stopIndex(s: GameState, spin: Spin, i: number, elapsed?: number) {
  const from =
    elapsed === undefined
      ? automaticOrigin(s, spin, i)
      : wrap(s.positions[i] - nextAlignedStep(reelSteps(elapsed)));
  const role = wrongOrder(spin, i) ? "miss" : drawnLine(spin);
  const nav =
    role === "miss" ? [] : (spin.nav?.slice(spin.stopped.length + 1) ?? []);
  const board = s.positions.map((p, n) => (spin.stopped.includes(n) ? p : -1));
  const positions =
    elapsed === undefined ? fullTravel[wrap(from)] : reachable[from];
  const aim = positions.some((p) => aimsAt(role, i, p));
  const hasSeven = board.some((p, n) => p >= 0 && windows[n][p].seven);
  const safe = (p: number, line = role, order = nav) => {
    board[i] = p;
    return safeBoard(line, order, board);
  };
  let legal: number | undefined;
  for (const p of positions) {
    if ((aim && !aimsAt(role, i, p)) || !safe(p)) continue;
    legal ??= p;
    if (hasSeven && windows[i][p].seven) continue;
    if (
      i === 0 &&
      windows[i][p].left &&
      role !== "melon" &&
      role !== "cherry" &&
      role !== "middleCherry"
    )
      continue;
    return p;
  }
  if (legal !== undefined) return legal;

  // A spin saved by the previous stop controller may already have a
  // partial board that cannot guarantee the intended line. Keep the
  // remaining stops within the actual reachable window in that case too.
  return (
    positions.find((p) => safe(p)) ??
    positions.find((p) => safe(p, "miss", [])) ??
    positions[0]
  );
}
function seat(s: GameState, i: number, p: number) {
  s.positions[i] = p;
  s.centers[i] = symbolAt(i, p);
  if (s.spin) s.spin.centers[i] = s.centers[i];
}
export function land(s: GameState, i: number, elapsed?: number) {
  if (!s.spin) return;
  seat(s, i, stopIndex(s, s.spin, i, elapsed));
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
export function freezePositions(from: number[]) {
  return from.map((p, i) => wrap(p + (i === 1 ? 1 : -1)));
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
  } else if (s.czFreeze) {
    // A losing freeze starts the normal spin at the shifted window.
    s.positions = freezePositions(s.positions);
  } else {
    return verdict;
  }
  s.centers = s.positions.map((p, i) => symbolAt(i, p));
  return verdict;
}
export const homePositions = [6, 0, 10];
export const homeCenters = () => homePositions.map((p, i) => symbolAt(i, p));

export function validReels(s: GameState, positions: unknown) {
  if (
    !Array.isArray(positions) ||
    positions.length !== strips.length ||
    !positions.every(
      (p, i) =>
        Number.isInteger(p) &&
        p >= 0 &&
        p < stopCount &&
        symbolAt(i, p) === s.centers[i],
    )
  )
    return false;
  const { spin, lastRole } = s;
  if (spin?.role === "middleCherry") {
    const board = positions.map((p, i) => (spin.stopped.includes(i) ? p : -1));
    return safeBoard("middleCherry", [], board);
  }
  return (
    !!spin ||
    lastRole !== "middleCherry" ||
    visibleLine(positions) === "middleCherry"
  );
}
