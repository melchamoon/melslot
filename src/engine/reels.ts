import type { GameState, JudgeKind, Role, Seven, Spin } from "./types.ts";
import { alignsReels } from "./verdict.ts";
import { enteringStory } from "./hold-story.ts";
import { aims as hasAimAssist } from "../skills/progress.ts";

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
  if (role === "cherry") return i === 0 ? [1] : [];
  if (role === "middleCherry") {
    // Without the cherry in the left window the same role lines up replays.
    if (positions && symbolAt(0, positions[0]) !== 2) return [up[i]];
    return i === 0 ? [0] : [];
  }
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
// Only from the stopped left reel, never from the role that was drawn.
export function showsMiddleCherry(s: Pick<GameState, "spin" | "positions">) {
  return (
    (!s.spin || s.spin.stopped.includes(0)) && symbolAt(0, s.positions[0]) === 2
  );
}
const windows = strips.map((row, i) =>
  row.map((_, p) => {
    const view = rows.map((r) => symbolAt(i, p, r));
    return {
      view,
      seven: view.includes(0) || view.includes(3),
      cherry: view.includes(2),
      melon: view.includes(4),
    };
  }),
);

// A clean miss and an ambiguous board are different. An ambiguous board
// cannot be used even for a missed aim or an incorrect stop order.
type Payline = Role | "common" | "slant" | "spill";
function strongLine(positions: number[]) {
  return lines.find(
    (line) =>
      line !== middle &&
      line.every(
        (row, i) => symbolAt(i, positions[i], row) === (i === 2 ? 7 : 6),
      ),
  );
}
// A bell with a stop order pays 15 medals on the middle line only. Any other
// way to stop it shows one of these figures and pays one medal: three bells on
// the top, bottom or rising line, or two bells beside a replay in the middle.
// The last ones serve a player who aimed well and then stopped the wrong reel.
const spilled = ([a, b, c]: number[]) =>
  b === 1 && ((a === 6 && c === 1) || (a === 1 && c === 6));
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
      if (a === 1)
        found = line === middle ? "bell" : line === down ? "common" : "spill";
      else if (a === 6 && line === middle) found = "replay";
      else if (a === 6 && line === up) found = "slant";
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
    } else if (line === middle && spilled([a, b, c])) {
      if (found !== "miss") return null;
      found = "spill";
    }
  }
  return found;
}

// Pressing the first reel within half a turn of a seven counts as aiming at
// it. Without assistance the bells that slide in from either half never
// overlap, so the stopped reel still tells which seven was aimed at.
const redHalf = [0, 3, 5];
export const aimedSeven = (reel: number, from: number): Seven =>
  wrap(from - redHalf[reel]) < stopCount / 2 ? "red" : "blue";

// The line the reels are heading for. A bell with a stop order also keeps the
// reels to go, and its seven until the first stop.
interface Plan {
  line: Payline;
  order: readonly number[];
  seven?: Seven;
}
function drawnPlan({ role, common, answer, assistedBell }: Spin): Plan {
  if (role === "premium") return { line: "miss", order: [] };
  if (role !== "bell") return { line: role, order: [] };
  if (common) return { line: "common", order: [] };
  if (!answer) throw Error("bell without a stop order");
  if (assistedBell) return { line: "bell", order: answer.order };
  return { line: "bell", ...answer };
}
function follow(plan: Plan, i: number, aimed?: Seven): Plan {
  if (plan.line !== "bell") return plan;
  const { order, seven } = plan;
  return order[0] === i && (!seven || seven === aimed)
    ? { line: "bell", order: order.slice(1) }
    : { line: "spill", order: [] };
}
function planAfter(spin: Spin, positions: number[]) {
  return spin.stopped.reduce(
    (plan, i) =>
      follow(
        plan,
        i,
        symbolAt(i, positions[i]) === 1
          ? aimedSeven(i, positions[i])
          : undefined,
      ),
    drawnPlan(spin),
  );
}

export const maxSlide = 4;
const reachable = Array.from({ length: stopCount }, (_phase, from) =>
  Array.from({ length: maxSlide + 1 }, (_, slide) => wrap(from - slide)),
);
const fullTravel = Array.from({ length: stopCount }, (_phase, from) =>
  Array.from({ length: stopCount }, (_, slide) => wrap(from - slide)),
);

function aimsAt(line: Payline, i: number, p: number, board: number[]) {
  if (line === "melon") return melonAt(i, p);
  if (line === "cherry") return i === 0 && symbolAt(i, p) === 5;
  if (line === "middleCherry")
    // The BARs join in only once the cherry is there. Before that the other
    // reels keep the rising replays open.
    return i === 0
      ? symbolAt(i, p) === 2
      : board[0] >= 0 &&
          symbolAt(0, board[0]) === 2 &&
          symbolAt(i, p, down[i]) === 5;
  return false;
}

function timedLine(line: Payline, board: number[]): Payline {
  if (line === "cherry")
    return aimsAt(line, 0, board[0], board) ? line : "miss";
  if (line === "middleCherry")
    return aimsAt(line, 0, board[0], board) ? line : "slant";
  if (line === "melon")
    return board.every((p, i) => aimsAt(line, i, p, board)) ? line : "miss";
  return line;
}

// A partial board is safe only if every possible next press can reach
// another safe board. The final board must display exactly the paid line
// (or a clean miss). Cache this small, finite search across games.
const timedBoards = new Map<string, Map<number, boolean>>();
const boardKey = (board: number[]) =>
  board.reduce((key, p) => key * (stopCount + 1) + p + 1, 0);

function safeBoard(plan: Plan, board: number[]): boolean {
  const context = plan.line + ":" + plan.order.join("") + (plan.seven ?? "");
  let cache = timedBoards.get(context);
  if (!cache) timedBoards.set(context, (cache = new Map()));
  const key = boardKey(board);
  const known = cache.get(key);
  if (known !== undefined) return known;
  let safe = true;
  if (!board.includes(-1))
    safe = visibleLine(board) === timedLine(plan.line, board);
  else {
    for (let i = 0; i < strips.length && safe; i++) {
      if (board[i] !== -1) continue;
      const stops = (aimed: Seven) => {
        const next = follow(plan, i, aimed);
        const legal = strips[i].map((_, p) => {
          board[i] = p;
          return safeBoard(next, board);
        });
        board[i] = -1;
        const aims = strips[i].map((_, p) => aimsAt(next.line, i, p, board));
        return { legal, aims };
      };
      const red = stops("red");
      // The seven only matters to the first stop of a bell.
      const blue = plan.seven ? stops("blue") : red;
      safe = reachable.every((positions, from) => {
        const { legal, aims } = aimedSeven(i, from) === "red" ? red : blue;
        const aim = positions.some((p) => aims[p]);
        return positions.some((p) => legal[p] && (!aim || aims[p]));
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

// A figure that names its role at a glance. It only picks among legal stops.
const melonFigure = (i: number, p: number) =>
  symbolAt(i, p, down[i]) === 4 && symbolAt(i, p, 1) === 6;
const cherryShown = (board: number[]) =>
  board[0] >= 0 && symbolAt(0, board[0], 1) === 2;
function figure(line: Payline, i: number, p: number, board: number[]) {
  // A bell in the middle of the right reel tells a cherry from a strong
  // session line, which never stops one there.
  if (line === "cherry")
    return i === 2 && cherryShown(board) && symbolAt(i, p) === 1;
  // Two melons on the falling line that the right reel does not complete.
  if (line === "strong" && i < 2)
    return (
      board[1 - i] >= 0 && melonFigure(1 - i, board[1 - i]) && melonFigure(i, p)
    );
  return false;
}
// A replay above the middle reel would close the top line with that bell.
const blocksBell = (line: Payline, i: number, p: number) =>
  line === "cherry" && i === 1 && symbolAt(i, p, -1) === 6;
// Fruit in the left window belongs to its own role. A cherry or a melon that
// got away shows nothing there that a miss would not.
function strayFruit(line: Payline, p: number) {
  const { cherry, melon } = windows[0][p];
  return line !== "melon" && (cherry || (melon && line !== "strong"));
}

function stopIndex(s: GameState, spin: Spin, i: number, elapsed?: number) {
  const plan = planAfter(spin, s.positions);
  const assisted = elapsed !== undefined && hasAimAssist(s, spin);
  const from =
    elapsed === undefined
      ? automaticOrigin(s, spin, i)
      : wrap(s.positions[i] - nextAlignedStep(reelSteps(elapsed)));
  const next = follow(
    plan,
    i,
    elapsed === undefined || assisted ? plan.seven : aimedSeven(i, from),
  );
  const { line } = next;
  const board = s.positions.map((p, n) => (spin.stopped.includes(n) ? p : -1));
  const hasSeven = board.some((p, n) => p >= 0 && windows[n][p].seven);
  let positions = elapsed === undefined ? fullTravel[from] : reachable[from];
  // An assisted press still uses the actual reel angle and stop order.
  // Any reachable centre bell can pay, even across the colour boundary.
  if (line === "bell" && plan.seven && !assisted)
    positions = positions.filter((p) => aimedSeven(i, p) === plan.seven);
  const target = (p: number) => aimsAt(line, i, p, board);
  let aims = positions.filter(target);
  // Only sparse fruit can be out of reach. Optional BARs on the other
  // reels of a middle cherry never need an extra pull.
  if (
    assisted &&
    !aims.length &&
    (line === "melon" ||
      (i === 0 && (line === "cherry" || line === "middleCherry")))
  )
    aims = fullTravel[from].filter(target);
  const safe = (p: number) =>
    safeBoard(
      next,
      board.map((q, n) => (n === i ? p : q)),
    );
  const legal = (aims.length ? aims : positions).filter(safe);
  const clean = (p: number) =>
    !(hasSeven && windows[i][p].seven) &&
    !(cherryShown(board) && blocksBell(line, i, p)) &&
    !(i === 0 && !aims.length && strayFruit(line, p));
  const stop =
    legal.find((p) => figure(line, i, p, board)) ??
    legal.find(clean) ??
    legal[0];
  if (stop === undefined) throw Error("no legal reel stop");
  // Keep the first press settled through a reload or a later skill toggle.
  // The seven shown by the navigation must stay the same until the last stop.
  if (
    assisted &&
    line === "bell" &&
    plan.seven &&
    aimedSeven(i, stop) !== plan.seven
  )
    spin.assistedBell = true;
  return stop;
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
  const { role } = spin;
  const line = visibleLine(s.positions);
  if (role === "middleCherry" && line === "slant") return role;
  return role !== "premium" && line === drawnPlan(spin).line ? role : "miss";
}

/** A bell saved before its order asked for a seven has no answer. It gets one,
    and the reels stop again without drawing or paying. */
export function upgradeBell(s: GameState) {
  const { spin } = s;
  if (!spin || spin.role !== "bell" || spin.common || spin.answer) return;
  const order = spin.nav?.[0] ? spin.nav : [1, 0, 2];
  spin.answer = { order, seven: "red" };
  if (spin.nav) spin.nav = order;
  const { stopped } = spin;
  spin.stopped = [];
  for (const i of stopped) {
    land(s, i);
    spin.stopped.push(i);
  }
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
export function forwardTravel(from: number, to: number, elapsed: number) {
  const steps = reelSteps(elapsed);
  const next = nextAlignedStep(steps);
  return wrap(from - next - to) + (next - steps);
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
  if (spin) {
    if (spin.assistedBell !== undefined) {
      const first = spin.stopped[0];
      if (
        !Object.is(spin.assistedBell, true) ||
        !spin.nav ||
        !spin.answer ||
        spin.nav[0] !== first ||
        !s.skills?.levels.autoAim ||
        symbolAt(first, positions[first]) !== 1 ||
        aimedSeven(first, positions[first]) === spin.answer.seven
      )
        return false;
    }
    const board = positions.map((p, i) => (spin.stopped.includes(i) ? p : -1));
    return safeBoard(planAfter(spin, positions), board);
  }
  const line = visibleLine(positions);
  return (
    lastRole !== "middleCherry" || line === "middleCherry" || line === "slant"
  );
}
