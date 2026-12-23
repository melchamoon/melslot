// The debug side of STAR MINE: a cabinet one lever away from it, and draws that
// lean towards a chosen result.
import { borrow, broke, start, stop } from "../engine/game.ts";
import { decideJudge } from "../engine/live-judge.ts";
import {
  drawTurn,
  mineLoads,
  sum,
  type SkyAmount,
  type SkyTurn,
} from "../engine/sky.ts";
import type { GameState, Random, Role } from "../engine/types.ts";
import { resetForScene } from "./scenes.ts";

export const skyLucks = {
  big: "大量",
  back: "復活",
  end: "終了",
} as const;
export type SkyLuck = keyof typeof skyLucks;
export const isSkyLuck = (value: unknown): value is SkyLuck =>
  typeof value === "string" && Object.hasOwn(skyLucks, value);

/** Plays real games up to the blue sevens, so that every record is right. */
export function prepareSky(own: GameState, rng = Math.random) {
  const state = structuredClone(resetForScene(own));
  // The win, the game that confirms it and the LIVE JUDGE.
  for (const flag of ["judge", "", ""] as const) {
    if (broke(state)) borrow(state);
    if (!start(state, flag, rng)) return undefined;
    for (const reel of state.spin?.nav ?? [0, 1, 2]) stop(state, reel);
  }
  if (!decideJudge(state, rng, "blue")) return undefined;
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
