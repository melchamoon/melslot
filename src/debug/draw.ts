import { previewAmount } from "./judge.ts";
import { isBonus, isRole } from "../engine/rules.ts";
import { withStory } from "../engine/hold-story.ts";
import { winningVerdict } from "../engine/verdict.ts";
import { start, broke } from "../engine/game.ts";
import { prepareCZ } from "../engine/session-cz.ts";
import type { GameState, Random } from "../engine/types.ts";
import { applyPracticeDetails } from "./practice.ts";
import { configuredTrack, describe } from "./draw-plans.ts";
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
    s.judge?.kind === "double" ||
    ((s.judge || s.amount) &&
      prefs.force !== "common" &&
      (!isRole(prefs.force) || isBonus(prefs.force)));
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
      configuredTrack(s, plan.track);
      s.left = plan.left;
    }
    return;
  }
  if (plan.zone === "at") {
    if (s.mode !== "rush" && s.bonusType !== "opening") return;
    if (plan.judge) prefs.judge = describe("judge", details).data;
    const opening = plan.phase === "opening";
    s.mode = opening ? "bonus" : "rush";
    s.bonusType = opening ? "opening" : "";
    s.verdict = opening ? winningVerdict(s) : null;
    s.upper = plan.upper;
    s.phase =
      plan.phase === "opening" ? (plan.upper ? "main" : "intro") : plan.phase;
    s.left = plan.left;
    s.resume = opening ? (plan.upper ? 50 : 20) : s.left;
    s.hold = plan.hold ? withStory(s, plan.hold) : null;
    s.attack = null;
    s.accel = s.accelLeft = 0;
  } else {
    if (
      s.mode !== "bonus" ||
      s.bonusType !== (flag === "countdown" ? "double" : flag)
    )
      return;
    s.resume = plan.resume;
    s.phase = plan.phase;
    if (plan.left !== undefined) {
      s.attack = null;
      s.left = plan.left;
    }
    if (plan.accel !== "auto") {
      s.accel = plan.accel;
      s.accelLeft = plan.accelLeft;
    }
  }
  configuredTrack(s, plan.track);
  s.skills = plan.skills;
  s.points = plan.points;
  s.doubleNext = plan.doubleNext;
  s.boxes = [];
}
