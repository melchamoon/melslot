import { previewAmount } from "./judge.ts";
import { isBonus, isRole } from "../engine/rules.ts";
import { placeBonus, placeRush, placeTrack } from "../engine/entry.ts";
import { start, broke } from "../engine/game.ts";
import { prepareCZ } from "../engine/session-cz.ts";
import type { GameState, Random } from "../engine/types.ts";
import { applyPracticeDetails } from "./practice.ts";
import { describe } from "./draw-plans.ts";
import type { DebugPreferences } from "./preferences.ts";

// A queued plan and the in-flight override are separate: choosing the next
// draw while the reels are moving must never modify the current one.
export function startDebug(
  s: GameState,
  prefs: DebugPreferences,
  rng: Random = Math.random,
) {
  if (s.spin || (s.attack && !s.verdict) || broke(s)) return false;
  // A zone or another award cannot replace an active JUDGE. Leave it
  // queued until the next eligible spin, including across saved sessions.
  const waiting =
    (s.judge || s.amount) &&
    prefs.force !== "common" &&
    (!isRole(prefs.force) || isBonus(prefs.force));
  const { details } = prefs;
  const force = waiting ? "" : prefs.force;
  const decided = s.judge?.step === "seven";
  const preview =
    decided && prefs.judge ? describe("judge", prefs.judge).plan : undefined;
  const amount = preview?.zone === "judge" ? preview : undefined;
  const plan = force && details ? describe(force, details).plan : undefined;
  if (plan?.zone === "cz") prepareCZ(s, plan.preset);
  const role =
    plan?.zone === "cz"
      ? plan.role
      : force || (amount?.kind === "blue" ? amount.role : "");
  if (!start(s, role, rng, plan?.zone === "park" ? plan.preset : undefined))
    return false;
  if (amount) previewAmount(s, amount);
  if (decided || (!s.judge && !s.hold?.pending)) delete prefs.judge;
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

// Let the normal award and accounting run first. Starting a scene midway
// never pays the prize twice or consumes the next draw's settings.
export function finishDebug(s: GameState, prefs: DebugPreferences) {
  if (s.spin || !prefs.inFlight) return;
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
      (flag === "finale" && s.mode === "rush")
    ) {
      placeTrack(s, plan.track);
      s.left = plan.left;
    }
    return;
  }
  if (plan.zone === "at") {
    if (s.mode !== "rush" && s.bonusType !== "opening") return;
    if (plan.judge) prefs.judge = describe("judge", details).data;
    placeRush(s, plan);
    return;
  }
  if (
    s.mode === "bonus" &&
    s.bonusType === (flag === "countdown" ? "double" : flag)
  )
    placeBonus(s, plan);
}
