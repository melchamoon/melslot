import { activeCeiling } from "./ceiling.ts";
import { debugBuild } from "../build.ts";
import { startBlueTurn } from "./bonus-amount.ts";
import { drawRole } from "./draw-role.ts";
import { pointDraw, prologueSkill } from "./gifts.ts";
import { currentLegend, rollLegend } from "./legend.ts";
import { commonBell, direct, nextCeiling, normalDraw } from "./normal.ts";
import { enterParkPreview, type ParkPreset } from "./park.ts";
import { isPracticeFlag, presetCue } from "./practice.ts";
import { stopCount, strips } from "./reels.ts";
import { readyForFinale } from "./results.ts";
import { bonusConsumption, isFlag, isRole, roles } from "./rules.ts";
import { chooseTiming, sessionWin } from "./session-signal.ts";
import { sessionDraw, takeCZ } from "./session-cz.ts";
import type {
  Flag,
  SessionColor,
  GameState,
  Outcome,
  Random,
  Role,
  RushDraw,
} from "./types.ts";
import { rushDraw } from "./rush.ts";

const orders = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
];
function cherryAward(s: GameState, rng: Random): Outcome {
  if (s.mode === "extra") return "legend";
  if (s.mode === "normal" || s.mode === "cz")
    return rng() < 0.125 ? "legend" : "at";
  return "";
}
function resultCenters(role: Role, rng: Random) {
  // Preserve the three independent reel draws on a miss. Only the stop
  // timing changes the displayed positions, never a subsequent lottery.
  if (role === "miss")
    return strips.map((row) => row[Math.floor(rng() * stopCount)]);
  const id = roles[role][2] ?? 0;
  return [id, id, id];
}
// A debug preset may replace the current zone before the stake is taken.
export function prepareSpinDraw(
  s: GameState,
  requested: Flag | "",
  parkPreset?: ParkPreset,
  skipParkGate = false,
) {
  const ending = s.mode === "finale";
  const reserved = ending || !!s.judge || !!s.amount;
  const czPreset = debugBuild && !reserved ? takeCZ(s) : undefined;
  const orderBell = requested === "orderBell";
  const draw = orderBell ? "bell" : requested;
  const allowed = !reserved || draw === "common" || isRole(draw);
  const force: Flag | "" = debugBuild && allowed && isFlag(draw) ? draw : "";
  const origin = force === "park" ? enterParkPreview(s, parkPreset) : undefined;
  return {
    ending,
    czPreset,
    orderBell,
    force,
    origin,
    parkPreset,
    skipParkGate: debugBuild && skipParkGate && force !== "park",
  };
}

export function drawSpin(
  s: GameState,
  {
    ending,
    czPreset,
    orderBell,
    force,
    origin,
    parkPreset,
    skipParkGate,
  }: ReturnType<typeof prepareSpinDraw>,
  {
    betCost,
    verdict,
  }: {
    betCost: number;
    verdict: GameState["verdict"];
  },
  rng: Random,
) {
  if (s.ceiling === null) s.ceiling = nextCeiling(s.setting, rng());
  if (force || czPreset) s.forced++;
  let revive = false;
  let intensity: SessionColor | undefined;
  const blueTurn = s.amount?.kind === "blue";
  const deciding = blueTurn || !!s.judge;
  const upperReveal = verdict?.kind === "upper";
  let role =
    force && isRole(force)
      ? force
      : drawRole(
          blueTurn || s.judge?.step === "live" ? "normal" : s.mode,
          rng(),
          s.setting,
        );
  let event: Outcome, rush: RushDraw | null | undefined;
  const ceilingOnly =
    s.setting === 0 && (s.mode === "normal" || s.mode === "cz");
  const ceilingDrive =
    ceilingOnly && (!force || isRole(force)) && s.since + 1 >= activeCeiling(s);
  if (ending || deciding || upperReveal) {
    if (force === "common") role = "bell";
    else if (blueTurn && force && orderBell) role = "miss";
    event = "";
  } else if (force === "common" && s.mode === "rush") {
    // A forced common bell still advances an in-progress ST story.
    role = "bell";
    rush = rushDraw(s, role, rng);
    event = "";
  } else if (force && !isRole(force)) {
    switch (force) {
      case "park":
      case "common":
        event = "";
        break;
      case "reverse":
        event = "cz";
        break;
      default:
        event = isPracticeFlag(force) ? "prelude" : force;
    }
    role =
      force === "common"
        ? "bell"
        : force === "reverse"
          ? "chance"
          : force === "park" && parkPreset?.tone === "red"
            ? "cherry"
            : "miss";
  } else if (ceilingDrive) {
    event = "legend";
    if (s.mode === "cz") intensity = "rainbow";
  } else if (role === "middleCherry" && s.mode !== "rush" && !ceilingOnly) {
    event = cherryAward(s, rng);
    if (s.mode === "cz" || s.mode === "extra") intensity = "rainbow";
  } else if (s.mode === "rush") {
    rush = rushDraw(s, role, rng);
    event = "";
  } else if (s.mode === "normal") event = direct(s, rng) ? "at" : "";
  else if (s.mode === "cz" || s.mode === "extra") {
    const outcome = sessionDraw(s, role, rng, czPreset);
    event = outcome.event;
    intensity = outcome.color;
    revive = !!outcome.revive;
  } else event = "";
  // 中段チェリーの直行分は cherryAward で決定済み。
  const upperPass = s.mode === "extra" && event === "pass";
  if (!force && !czPreset && upperPass && rng() < 1 / 32) event = "legend";
  if (
    !ceilingDrive &&
    role !== "middleCherry" &&
    event === "legend" &&
    s.mode !== "extra"
  )
    role = "premium";
  const common =
    force === "common" ||
    (blueTurn && !force && role === "bell" && commonBell(s, rng));
  // SKY BONUSの通常ベルは、ナビを出さない左中右の入賞形を使う。
  const nav =
    verdict?.kind !== "opening" &&
    ((debugBuild && orderBell) ||
      s.mode === "bonus" ||
      ending ||
      (s.mode === "legend" && !s.judge)) &&
    role === "bell" &&
    !common
      ? orders[blueTurn ? 0 : Math.floor(rng() * 6)]
      : null;
  const track =
    event === "at" || event === "pass" || event === "top"
      ? rng() < 0.5
        ? "drum"
        : "guitar"
      : s.track;
  s.spin = {
    betCost,
    forced: !!force || !!czPreset,
    setting: s.setting,
    role,
    event,
    centers: resultCenters(role, rng),
    stopped: [],
    nav,
    track,
    rush: rush ?? null,
    points:
      !deciding &&
      s.mode === "bonus" &&
      !currentLegend(s) &&
      s.bonusType !== "opening" &&
      !event
        ? pointDraw(s, role, rng)
        : null,
  };
  if (common) s.spin.common = true;
  if (verdict) s.spin.verdict = verdict;
  if (sessionWin(s.mode, event)) {
    const timing = czPreset?.timing;
    // Neither presentation draw advances the gameplay RNG.
    const [phase, sound] = crypto.getRandomValues(new Uint32Array(2));
    s.spin.signal = {
      chime: czPreset?.chime ?? sound < 2 ** 31,
      kind: s.mode === "extra" ? "extra" : s.high ? "high" : "cz",
      timing: revive
        ? "revive"
        : timing && timing !== "auto"
          ? timing
          : chooseTiming(phase / 2 ** 32),
    };
  }
  if (intensity) s.spin.intensity = intensity;
  if (revive) s.spin.revive = true;
  if (ending || deciding || upperReveal) {
    if (blueTurn) startBlueTurn(s, s.spin, rng);
    return;
  }
  if (event === "boost") {
    s.spin.boost = 32;
    s.spin.boostView = "first";
  }
  if (czPreset) s.spin.sessionOrigin = czPreset.origin;
  if (origin) s.spin.sessionOrigin = origin;
  if (s.mode === "bonus" && s.bonusType === "opening" && !event) {
    const skill = prologueSkill(s, role, rng);
    if (skill) s.spin.openingSkill = skill;
  }
  // The practice lamps tell common bells from the rest, so decide it first.
  if (
    !force &&
    (s.mode === "normal" || s.mode === "cz") &&
    role === "bell" &&
    commonBell(s, rng)
  )
    s.spin.common = true;
  if (force && isPracticeFlag(force)) s.spin.cue = presetCue(s, force, rng);
  if (s.mode === "normal" && !event)
    normalDraw(s, s.spin, rng, origin ? parkPreset : undefined, skipParkGate);
  rollLegend(s, s.spin, rng);
  const consumption = bonusConsumption(s.spin);
  if (
    !event &&
    s.mode === "bonus" &&
    !currentLegend(s) &&
    s.left <= consumption &&
    readyForFinale(s, consumption)
  )
    s.spin.afterFinale = rng() < 1 / 32;
  // Only a guaranteed transfer at this stop needs its own upgrade draw.
  if (
    !force &&
    !event &&
    !rush?.right &&
    !s.upper &&
    (s.upperTicket || role === "middleCherry") &&
    ((s.mode === "rush" && (s.left === 1 || s.phase === "st") && !rush?.hold) ||
      (s.mode === "bonus" &&
        (s.phase === "st" || !s.resume) &&
        s.left <= consumption &&
        !currentLegend(s) &&
        !readyForFinale(s, consumption)))
  )
    s.spin.ticketDrive = rng() < 1 / 32;
}
