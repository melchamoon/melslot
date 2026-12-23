import type { GameState, Spin } from "./types.ts";

// A middle cherry in normal play has already won. The two players promise
// the live over the next three games, and the last of them pays the award.
const pledgeGames = 3;
export interface Pledge {
  left: 1 | 2 | 3;
  award: "at" | "legend";
}

// The cherry has settled, and the lever that starts the promise is next.
export const pledgeWaiting = (s: Pick<GameState, "pledge" | "spin">) =>
  !s.spin && s.pledge?.left === pledgeGames;

// 1 to 3 from the first lever until the reels announce the award, else 0.
export function pledgeTurn(s: Pick<GameState, "pledge" | "spin" | "scene">) {
  if (s.scene?.pledge) return pledgeGames;
  if (!s.pledge) return 0;
  return pledgeGames - s.pledge.left + (s.spin ? 1 : 0);
}

// The outgoing stage stays on screen up to this lever.
export function drawPledge(s: GameState, { left, award }: Pledge) {
  s.boostView = "";
  delete s.boostTalk;
  delete s.boostRare;
  return left === 1 ? award : "";
}

// Return whether the promise owns this game. The last one drops it and
// settles like any other direct award.
export function settlePledge(s: GameState, spin: Spin) {
  if (spin.pledge) {
    s.cue = s.park = s.stamps = null;
    s.boost = 0;
    s.pledge = { left: pledgeGames, award: spin.pledge };
    return true;
  }
  if (!s.pledge) return false;
  const { left, award } = s.pledge;
  if (left === 1) {
    delete s.pledge;
    return false;
  }
  s.pledge = { left: left === 3 ? 2 : 1, award };
  return true;
}

const isAward = (value: unknown): value is Pledge["award"] =>
  value === "at" || value === "legend";

export function restorePledge(s: GameState, saved: GameState) {
  const { pledge } = saved;
  const { spin } = s;
  if (
    spin?.pledge !== undefined &&
    (!isAward(spin.pledge) ||
      pledge ||
      spin.event ||
      spin.role !== "middleCherry" ||
      s.mode !== "normal")
  )
    throw Error("invalid pledge draw");
  if (pledge === undefined) return;
  const { left, award } = pledge;
  if (
    ![1, 2, 3].includes(left) ||
    !isAward(award) ||
    s.mode !== "normal" ||
    s.cue ||
    s.park ||
    (spin && spin.event !== (left === 1 ? award : ""))
  )
    throw Error("invalid pledge");
  s.pledge = { left, award };
}
