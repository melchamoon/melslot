import { previewAmount } from "./judge.ts";
import { isRole } from "../engine/rules.ts";
import { placeRush, placeTrack } from "../engine/entry.ts";
import { start, stop, broke } from "../engine/game.ts";
import { prepareCZ } from "../engine/session-cz.ts";
import type { GameState, Random } from "../engine/types.ts";
import { applyPracticeDetails } from "./practice.ts";
import type { Draft } from "./draw-fields.ts";
import { describe } from "./draw-plans.ts";
import type { DebugPreferences } from "./preferences.ts";
import { startTalk } from "./talk-stage.ts";

// The picture chosen for the card that this lever has just published.
function showPicture(s: GameState, details: Draft) {
  if (s.bonusNotice?.kind !== "judge") return;
  const { plan } = describe("judge", details);
  if (plan?.zone !== "judge" || plan.premiere === "auto") return;
  if (plan.premiere === "none") delete s.premiere;
  else s.premiere = plan.premiere;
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
    prefs.force !== "orderBell" &&
    !isRole(prefs.force);
  const force = waiting ? "" : prefs.force;
  const decided = s.judge?.step === "seven";
  const preview =
    decided && prefs.judge ? describe("judge", prefs.judge).plan : undefined;
  const amount = preview?.zone === "judge" ? preview : undefined;
  const plan = force && details ? describe(force, details).plan : undefined;
  if (plan?.zone === "cz") prepareCZ(s, plan.preset);
  // Keep only the ST preview on its selected path through the failure lever.
  if (!force && !s.hold && !s.rematch) delete prefs.fixedStory;
  const role =
    plan?.zone === "cz"
      ? plan.role
      : force ||
        (prefs.fixedStory && (s.hold || s.rematch)
          ? "miss"
          : amount?.kind === "blue"
            ? amount.role
            : "");
  if (
    !start(
      s,
      role,
      rng,
      plan?.zone === "park" ? plan.preset : undefined,
      prefs.skipParkGate,
    )
  )
    return false;
  delete prefs.skipParkGate;
  if (prefs.judge) showPicture(s, prefs.judge);
  if (amount) previewAmount(s, amount);
  if (decided || (!s.judge && !s.hold && !s.rematch)) delete prefs.judge;
  delete prefs.inFlight;
  if (plan?.zone === "practice") applyPracticeDetails(s, force, plan.details);
  else if (
    force &&
    details &&
    plan &&
    plan.zone !== "cz" &&
    plan.zone !== "park"
  ) {
    prefs.inFlight = { flag: force, details };
  }
  if (!waiting) {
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
    plan.zone === "park"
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
