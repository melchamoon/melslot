import { isRole, lotteryRole } from "../engine/rules.ts";
import { placeRush, placeTrack } from "../engine/entry.ts";
import { maxStageGames } from "../engine/boost.ts";
import type { Climb } from "../engine/climb.ts";
import { start, stop, broke } from "../engine/game.ts";
import { prepareCZ } from "../engine/session-cz.ts";
import type { SkyTurn } from "../engine/sky.ts";
import type { Flag, GameState, Random } from "../engine/types.ts";
import { beforeSettlement, holdScene } from "../scene-view.ts";
import { settleScenery } from "../scenery.ts";
import { applyPracticeDetails } from "./practice.ts";
import type { Draft } from "./draw-fields.ts";
import { describe } from "./draw-plans.ts";
import type { DebugPreferences } from "./preferences.ts";
import {
  type ClimbLuck,
  type PayNote,
  payRole,
  type SkyLuck,
  skipClimb,
  steerClimb,
  steerSky,
} from "./stages.ts";
import { startTalk } from "./talk-stage.ts";

// The picture chosen for the card that this lever has just published.
function showPicture(s: GameState, details: Draft) {
  if (s.bonusNotice?.kind !== "judge") return;
  const { plan } = describe("judge", details);
  if (plan?.zone !== "judge" || plan.premiere === "auto") return;
  if (plan.premiere === "none") delete s.premiere;
  else s.premiere = plan.premiere;
}

function steer(s: GameState, turn: SkyTurn | null, luck: SkyLuck, rng: Random) {
  if (!s.amount || !s.spin) return;
  if (steerSky(s.amount, turn, s.spin.role, luck, rng)) markForced(s);
}
function steerFlight(s: GameState, climb: Climb, luck: ClimbLuck, rng: Random) {
  if (s.spin && steerClimb(climb, s.left, lotteryRole(s.spin), luck, rng))
    markForced(s);
}
function setNote(s: GameState, note: PayNote) {
  const { spin } = s;
  if (!spin || spin.value === undefined) return;
  // A fixed addition is repeated even while the first five-game film plays.
  // It is a payout override, so it must not also earn a future addition.
  if (spin.stocked && s.cherryStock) {
    delete spin.stocked;
    if (!--s.cherryStock) delete s.cherryStock;
  }
  const released =
    s.parody?.route === "mai" &&
    s.parody.turn === 1 &&
    spin.role !== "middleCherry";
  spin.value = note + (released ? 500 : 0);
}
function markForced(s: GameState) {
  if (!s.spin || s.spin.forced) return;
  s.spin.forced = true;
  s.forced++;
}

// A visit whose line waits for the second game. The first lever only enters the
// park, and the rest of the conditions stay reserved for the next one.
function parkEntrance(plan: Plan, details?: Draft) {
  if (plan?.zone !== "park" || !plan.later) return undefined;
  const { preset } = plan;
  return {
    preset: { ...preset, tone: "normal" as const },
    rest: describe("park", {
      ...details,
      left: String(preset.left - 1),
      line: "entry",
    }).data,
  };
}

// A queued plan and the in-flight override are separate: choosing the next
// draw while the reels are moving must never modify the current one.
export function startDebug(
  s: GameState,
  prefs: DebugPreferences,
  rng: Random = Math.random,
) {
  if (s.spin || broke(s)) return false;
  // A reserved conversation belongs to the screen prepared for it. If that
  // screen is gone, the lever is an ordinary draw.
  const { talk } = prefs;
  delete prefs.talk;
  if (talk && !prefs.force && startTalk(s, talk, rng)) {
    delete prefs.skipParkGate;
    delete prefs.inFlight;
    return true;
  }
  // A zone or another award cannot replace an active JUDGE. Leave it
  // queued until the next eligible spin, including across saved sessions.
  const { details } = prefs;
  const waiting =
    (s.judge ||
      s.amount ||
      (s.mode === "finale" && (s.left || s.finaleDrive))) &&
    prefs.force !== "common" &&
    prefs.force !== "redBell" &&
    prefs.force !== "blueBell" &&
    !isRole(prefs.force);
  const force = waiting ? "" : prefs.force;
  const decided = s.judge?.step === "seven";
  const blue = s.amount || (decided && s.judge?.kind === "blue");
  const luck = blue ? prefs.skyLuck : undefined;
  const turn = s.amount?.turn ?? null;
  const plan = force && details ? describe(force, details).plan : undefined;
  const entrance = parkEntrance(plan, details);
  const { climbLuck } = prefs;
  const flying = !s.judge && !force ? s.legend?.climb : undefined;
  const missing = !!flying && !!climbLuck && skipClimb(s, climbLuck);
  const note = force ? undefined : prefs.payNote;
  const noted = payRole(s, note);
  if (plan?.zone === "cz") prepareCZ(s, plan.preset);
  // Keep only the ST preview on its selected path through the failure lever.
  if (!force && !s.hold && !s.rematch) delete prefs.fixedStory;
  const role =
    plan?.zone === "cz"
      ? plan.role
      : force ||
        noted ||
        (missing || (prefs.fixedStory && (s.hold || s.rematch)) ? "miss" : "");
  if (
    !start(
      s,
      role,
      rng,
      entrance?.preset ?? (plan?.zone === "park" ? plan.preset : undefined),
      prefs.skipParkGate,
    )
  )
    return false;
  delete prefs.skipParkGate;
  if (prefs.judge) showPicture(s, prefs.judge);
  if (luck) steer(s, turn, luck, rng);
  if (flying && climbLuck) steerFlight(s, flying, climbLuck, rng);
  if (noted && note) setNote(s, note);
  if (decided || (!s.judge && !s.hold && !s.rematch)) delete prefs.judge;
  delete prefs.inFlight;
  if (plan?.zone === "practice") applyPracticeDetails(s, force, plan.details);
  else if (plan?.zone === "omen") {
    if (s.pledge?.omen) {
      s.pledge.award = plan.award;
      if (plan.omen !== "auto") s.pledge.omen = plan.omen;
    }
  } else if (
    force &&
    details &&
    plan &&
    plan.zone !== "cz" &&
    plan.zone !== "park"
  ) {
    prefs.inFlight = { flag: force, details };
  }
  if (entrance) prefs.details = entrance.rest;
  else if (!waiting) {
    prefs.force = "";
    delete prefs.details;
  }
  return true;
}

export function stopDebug(
  s: GameState,
  prefs: DebugPreferences,
  index: number,
  elapsed?: number,
) {
  return stop(s, index, elapsed, (state) => finishDebug(state, prefs));
}

type Plan = ReturnType<typeof describe>["plan"];
// The training room itself, with no conversation or invitation around it.
function studioGames(flag: Flag, plan: Plan) {
  if (flag !== "boost") return undefined;
  if (!plan) return maxStageGames;
  if (plan.zone !== "practice") return undefined;
  const { boostPhase, boostEnd, boost } = plan.details;
  return boostPhase === "stage" && !boostEnd ? boost : undefined;
}
// These conditions describe the very next game, so that lever has to play it.
export function startsAtLever(flag: Flag, plan: Plan) {
  if (flag === "boost") return studioGames(flag, plan) === undefined;
  if (flag === "omen") return true;
  return plan?.zone === "cz" || plan?.zone === "park";
}

// Go to the chosen place at once, on a cabinet that has just been reset. The
// game that leads there is really played, so its award and records are the
// ordinary ones. False leaves the reservation for the next lever.
export function enterZone(
  s: GameState,
  prefs: DebugPreferences,
  rng: Random = Math.random,
) {
  const { force, details } = prefs;
  if (!force) return false;
  const plan = details && describe(force, details).plan;
  if (startsAtLever(force, plan)) return false;
  const boost = studioGames(force, plan);
  if (boost !== undefined) {
    s.boost = boost;
    s.boostView = "stage";
    settleScenery(s);
    prefs.force = "";
    delete prefs.details;
    prefs.skipParkGate = true;
    return true;
  }
  if (!startDebug(s, prefs, rng)) return false;
  const before = beforeSettlement(s);
  for (const reel of s.spin?.nav ?? [0, 1, 2]) stopDebug(s, prefs, reel);
  // An award waits for its lever behind the usual question. A place opens now.
  if (s.verdict) holdScene(s, before);
  return true;
}

// Let the normal award and accounting run first. Starting a scene midway
// never pays the prize twice or consumes the next draw's settings.
function finishDebug(s: GameState, prefs: DebugPreferences) {
  if (!prefs.inFlight) return;
  const { flag, details } = prefs.inFlight;
  delete prefs.inFlight;
  const { plan } = describe(flag, details);
  if (
    !plan ||
    plan.zone === "practice" ||
    plan.zone === "cz" ||
    plan.zone === "park" ||
    plan.zone === "omen"
  )
    return;
  if (plan.zone === "judge") {
    if (s.judge?.step === "win") prefs.judge = details;
    return;
  }
  if (plan.zone === "special") {
    if (
      (flag === "legend" && s.mode === "legend") ||
      (flag === "finale" && s.mode === "finale")
    ) {
      placeTrack(s, plan.track);
      if (flag === "finale") s.resume = plan.left;
      else s.left = plan.left;
    }
    return;
  }
  if (s.mode !== "rush" && s.bonusType !== "opening") return;
  if (plan.judge) prefs.judge = describe("judge", details).data;
  placeRush(s, plan);
}
