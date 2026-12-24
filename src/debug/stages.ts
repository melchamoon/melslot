// The debug side of the stages in the sky: a cabinet one lever away from STAR
// MINE or DUAL DRIVE, or in the middle of DUAL BONUS, and draws that lean
// towards a chosen result.
import { climbTop, drawClimb, type Climb } from "../engine/climb.ts";
import { borrow, broke, start, stop } from "../engine/game.ts";
import { decideJudge, openJudge } from "../engine/live-judge.ts";
import {
  drawTurn,
  mineLoads,
  sum,
  type SkyAmount,
  type SkyTurn,
} from "../engine/sky.ts";
import type { Flag, GameState, Random, Role } from "../engine/types.ts";
import { resetForScene } from "./scenes.ts";

export const skyLucks = {
  big: "大量",
  back: "復活",
  end: "終了",
} as const;
export const climbLucks = {
  moon: "月まで",
  back: "復活",
  end: "終了",
} as const;
export type SkyLuck = keyof typeof skyLucks;
export type ClimbLuck = keyof typeof climbLucks;
export const isSkyLuck = (value: unknown): value is SkyLuck =>
  typeof value === "string" && Object.hasOwn(skyLucks, value);
export const isClimbLuck = (value: unknown): value is ClimbLuck =>
  typeof value === "string" && Object.hasOwn(climbLucks, value);
/** What each rare role can add to DUAL BONUS. */
export const payRoles = {
  30: "cherry",
  50: "melon",
  100: "cherry",
  300: "strong",
  500: "middleCherry",
} as const satisfies Record<number, Role>;
export type PayNote = keyof typeof payRoles;
export const payNotes = [30, 50, 100, 300, 500] as const;
export const payNote = (value: unknown) =>
  payNotes.find((medals) => medals === value);
export const payLucks = Object.fromEntries(
  payNotes.map((medals) => [medals, String(medals)]),
);
export type StageId = "sky" | "climb" | "pay";

/** Plays real games up to the last lever before the stage, so that every
    record is right. */
export function prepareStage(own: GameState, id: StageId, rng = Math.random) {
  const state = structuredClone(resetForScene(own));
  const play = (flag: Flag | "" = "") => {
    if (broke(state)) borrow(state);
    if (!start(state, flag, rng)) return false;
    for (const reel of state.spin?.nav ?? [0, 1, 2]) stop(state, reel);
    return true;
  };
  // The win, the game that confirms it and the lever to LIVE JUDGE.
  for (const flag of [id === "sky" ? "judge" : "legend", ""] as const)
    if (!play(flag)) return undefined;
  if (!openJudge(state)) return undefined;
  // DUAL DRIVE opens with the lever itself. The sevens line up first.
  if (id === "sky" && !decideJudge(state, rng, "blue")) return undefined;
  // DUAL BONUS follows the whole flight. Its first game is already paid.
  if (id === "pay") {
    if (!decideJudge(state, rng)) return undefined;
    while (state.legend?.climb) if (!play()) return undefined;
  }
  if (broke(state)) borrow(state);
  return state;
}

/** Three loaded tubes that wait for the lever. */
const loaded = () => ({
  games: mineLoads,
  left: 1,
  stock: [
    [20, 10, 30],
    [10, 30, 20],
    [20, 50, 20],
  ],
});

/** Draws the turn of this lever again. The role stays as it was drawn. */
export function steerSky(
  a: SkyAmount,
  prior: SkyTurn | null,
  role: Role,
  luck: SkyLuck,
  rng: Random,
) {
  const big = luck === "big";
  if (!big) {
    // Only the first game skips ahead. The rest of the zone is real.
    if (prior) return false;
    Object.assign(a, loaded());
  }
  const worth = ({ gains, load, returns }: SkyTurn) =>
    big
      ? sum(gains.flat()) + sum(load ?? [])
      : Number(returns === (luck === "back"));
  let best: SkyTurn | undefined;
  for (let i = 0; i < (big ? 12 : 400); i++) {
    drawTurn(a, role, rng);
    if (a.turn && (!best || worth(a.turn) > worth(best))) best = a.turn;
    if (!big && best && worth(best)) break;
  }
  a.turn = best ?? a.turn;
  return true;
}

/** The role that this lever has to draw for a chosen note of DUAL BONUS. */
export const payRole = ({ mode, legend }: GameState, note?: PayNote) =>
  note && mode === "bonus" && legend ? payRoles[note] : undefined;

/** Skips the first lever ahead to a game that only a small role survives.
    True if this lever has to miss. */
export function skipClimb(s: GameState, luck: ClimbLuck) {
  const { legend } = s;
  if (luck === "moon" || !legend?.climb || legend.climb.turn) return false;
  Object.assign(legend.climb, { stage: climbTop - 1, stay: 2, games: 10 });
  Object.assign(legend, { total: 760, gains: 10, value: 60 });
  s.left = 0;
  return true;
}
/** Draws until the guitar rises, leaves for good or only looks as if. */
export function steerClimb(
  climb: Climb,
  left: number,
  role: Role,
  luck: ClimbLuck,
  rng: Random,
) {
  const { turn } = climb;
  if (!turn || (luck === "moon" ? turn.ends : !turn.ends)) return false;
  if (luck === "moon" && climb.stage === climbTop) return false;
  // Only the first game is chosen. The rest of the flight is real.
  if (luck !== "moon" && climb.games !== 10) return false;
  for (let i = 0; i < 600; i++) {
    const next = drawClimb(climb, left, role, rng);
    if (luck === "moon" ? next.rise : next.returns === (luck === "back")) {
      climb.turn = next;
      return true;
    }
  }
  return false;
}
