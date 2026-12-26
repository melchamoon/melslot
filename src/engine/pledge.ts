import { lengths } from "./parody-lengths.ts";
import { normalId } from "./parody.ts";
import { boostPhase, maxStageGames } from "./boost.ts";
import { parkDisplay } from "./park.ts";
import { validCue } from "./practice.ts";
import type { Cue, GameState, Random, Spin } from "./types.ts";

// Direct and ceiling omens last three games. Each parody has its own length.
export const pledgeGames = 3;
export type Award = "at" | "judge" | "legend";

// Six ways from an ordinary game to the live, each drawn as often as the
// others. The word chain has several sets of words.
export const omens = [
  ["phone"],
  ["beat"],
  ["sync"],
  ["stick"],
  ["chain-drum", "chain-song", "chain-sound"],
  ["shortcut"],
] as const;
export type Omen = (typeof omens)[number][number];
export function drawOmen(rng: Random): Omen {
  const n = rng() * omens.length;
  const words = omens[Math.floor(n)];
  return words[Math.floor((n % 1) * words.length)];
}
export const isOmen = (value: unknown): value is Omen =>
  omens.flat().some((omen) => omen === value);

export interface Pledge {
  left: number;
  award: Award;
  // The absence of an omen denotes a middle cherry.
  omen?: Omen;
  // The screen that the omen started on, once its first lever is pulled.
  cue?: Cue;
  parkTurn?: number;
}

// Keep the interrupted scene beneath the parody between games.
export const pledgeWaiting = (s: Pick<GameState, "pledge" | "spin">) =>
  !s.spin && !!s.pledge && !s.pledge.omen;

// 1 to 3 from the first lever until the reels announce the award, else 0.
export function pledgeTurn(s: Pick<GameState, "pledge" | "spin" | "scene">) {
  if (s.scene?.pledge) return pledgeGames;
  if (!s.pledge) return 0;
  if (!s.pledge.omen) return 1;
  return pledgeGames - s.pledge.left + (s.spin ? 1 : 0);
}

// The omen on screen, never the one that waits for its first lever.
export const shownOmen = (s: Pick<GameState, "pledge" | "spin" | "scene">) =>
  pledgeTurn(s) ? (s.scene?.omen ?? s.pledge?.omen) : undefined;

// The first lever gives up the visit and the practice for good. Only their
// screen stays, behind the words.
function leaveStage(s: GameState): Pick<Pledge, "cue" | "parkTurn"> {
  const cue = s.scene ? s.scene.cue : (s.cue ?? s.pledge?.cue);
  const turn = parkDisplay(s)?.turn;
  const room = boostPhase({ ...s, cue: cue ?? null }) === "stage";
  s.cue = s.park = s.stamps = null;
  s.boost = 0;
  s.boostView = room ? "stage" : "";
  if (turn !== undefined)
    return { parkTurn: Math.min(turn + 1, maxStageGames) };
  return cue ? { cue } : {};
}

// The outgoing stage stays on screen up to this lever.
export function drawPledge(s: GameState, { left, award, omen }: Pledge) {
  if (omen && left === pledgeGames)
    s.pledge = { left, award, omen, ...leaveStage(s) };
  else if (!omen) s.boostView = "";
  delete s.boostTalk;
  delete s.boostRare;
  return left === 1 ? award : "";
}

// The last game of an omen, for a result requested from the local menu.
export function finishOmen(s: GameState, award: Award, rng: Random) {
  const omen = s.pledge?.omen ?? drawOmen(rng);
  s.pledge = { ...leaveStage(s), left: 1, award, omen };
}

// Return whether the promise owns this game. The last one drops it and
// settles like any other direct award.
export function settlePledge(s: GameState, spin: Spin) {
  if (spin.pledge) {
    s.pledge = {
      left: !spin.omen && s.parody ? lengths[s.parody.id] - 1 : pledgeGames,
      award: spin.pledge,
      ...(spin.omen ? { omen: spin.omen } : {}),
    };
    if (spin.omen) return false;
    s.cue = s.park = s.stamps = null;
    s.boost = 0;
    return true;
  }
  if (!s.pledge) return false;
  const { left } = s.pledge;
  if (left === 1) {
    delete s.pledge;
    return false;
  }
  s.pledge = { ...s.pledge, left: left - 1 };
  return true;
}

// A middle cherry goes to the LIVE JUDGE, and an omen to the prologue BONUS.
const isAward = (value: unknown, omen?: Omen): value is Award =>
  value === "legend" || value === (omen ? "at" : "judge");

// Saves from before the LIVE JUDGE promised the prologue BONUS to a cherry.
function upgradePledge({ pledge, spin }: Pick<GameState, "pledge" | "spin">) {
  if (spin?.pledge === "at" && !spin.omen) spin.pledge = "judge";
  if (pledge?.award !== "at" || pledge.omen) return;
  pledge.award = "judge";
  if (spin?.event === "at") spin.event = "judge";
}

export function restorePledge(s: GameState, saved: GameState) {
  upgradePledge({ pledge: saved.pledge, spin: s.spin });
  const { pledge } = saved;
  const { spin } = s;
  if (
    (spin?.pledge !== undefined || spin?.omen !== undefined) &&
    (!isAward(spin.pledge, spin.omen) ||
      (spin.omen === undefined
        ? spin.role !== "middleCherry" && s.parody?.route !== "normal"
        : !isOmen(spin.omen)) ||
      pledge ||
      spin.event ||
      s.mode !== "normal")
  )
    throw Error("invalid pledge draw");
  if (!s.parody && ((spin?.pledge && !spin.omen) || (pledge && !pledge.omen))) {
    const id = normalId(s);
    s.parody = {
      id,
      route: "normal",
      turn: pledge
        ? Math.max(1, lengths[id] - pledge.left + Number(!!spin))
        : 1,
    };
  }
  if (pledge === undefined) return;
  if (pledge.omen && s.parody) throw Error("conflicting pledge");
  // Earlier saves counted the reverse spin as the final parody turn.
  const p = s.parody;
  if (
    !pledge.omen &&
    p?.route === "normal" &&
    pledge.left > 0 &&
    pledge.left === lengths[p.id] - p.turn + Number(!!spin) - 1
  ) {
    if (spin?.event) p.turn++;
    else pledge.left++;
  }
  const { left, award, omen, cue, parkTurn } = pledge;
  // Until its first lever, an omen hides behind an ordinary visit or practice.
  const hidden = omen !== undefined && left === pledgeGames && !spin;
  if (
    !Number.isInteger(left) ||
    left < 1 ||
    (!omen &&
      (!s.parody ||
        s.parody.route !== "normal" ||
        left !== lengths[s.parody.id] - s.parody.turn + Number(!!spin))) ||
    left > (!omen && s.parody ? lengths[s.parody.id] - 1 : pledgeGames) ||
    !isAward(award, omen) ||
    (omen !== undefined && !isOmen(omen)) ||
    s.mode !== "normal" ||
    (!hidden && (s.cue || s.park)) ||
    ((!omen || hidden) && (cue || parkTurn !== undefined)) ||
    (cue && (!validCue(cue) || parkTurn !== undefined)) ||
    (parkTurn !== undefined &&
      (!Number.isInteger(parkTurn) ||
        parkTurn < 2 ||
        parkTurn > maxStageGames)) ||
    (spin && spin.event !== (left === 1 ? award : ""))
  )
    throw Error("invalid pledge");
  s.pledge = {
    left,
    award,
    ...(omen ? { omen } : {}),
    ...(cue ? { cue } : {}),
    ...(parkTurn === undefined ? {} : { parkTurn }),
  };
}
