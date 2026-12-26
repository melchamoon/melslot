import {
  canStrike,
  current,
  driveRate,
  flagRoles,
  isFlagSkill,
} from "../skills/progress.ts";
import { byId } from "../skills/catalog.ts";
import { drawParody, lastTurn } from "./parody.ts";
import { lengths } from "./parody-lengths.ts";
import { drawSection, sessionEntry, sections } from "./session-run.ts";
import { debugBuild } from "../build.ts";
import { startBlueTurn } from "./bonus-amount.ts";
import { commonBellShare, drawRole } from "./draw-role.ts";
import { pointDraw } from "./gifts.ts";
import { currentLegend, rollLegend } from "./legend.ts";
import { direct, nextCeiling, normalDraw } from "./normal.ts";
import { enterParkPreview, type ParkPreset } from "./park.ts";
import {
  drawOmen,
  drawPledge,
  finishOmen,
  pledgeGames,
  pledgeTurn,
} from "./pledge.ts";
import { finalSong, isPracticeFlag, presetCue } from "./practice.ts";
import { stopCount, strips } from "./reels.ts";
import { readyForFinale } from "./results.ts";
import {
  bonusConsumption,
  isFlag,
  isRole,
  lotteryRole,
  roles,
} from "./rules.ts";
import { entersShrinePark } from "./shrine.ts";
import { sessionWin } from "./session-signal.ts";
import { takeCZ } from "./session-cz.ts";
import type {
  BellAnswer,
  Flag,
  GameState,
  Outcome,
  Random,
  Role,
  RushDraw,
  Seven,
  Spin,
} from "./types.ts";
import { rushDraw } from "./rush.ts";

// Eight answers in all. None of them starts on the left, so the usual play
// from the left always gets one medal and never needs to aim.
const orders = [
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
];
const sevens = ["red", "blue"] as const;
function drawAnswer(rng: Random, seven: Seven | ""): BellAnswer {
  const n = Math.floor(rng() * orders.length * sevens.length);
  return {
    order: [...orders[Math.floor(n / sevens.length)]],
    seven: seven || sevens[n % sevens.length],
  };
}
// A guess at a bell pays more than play from the left. The game that follows
// one takes that back by drawing no prize. Short zones that pay by the stop
// invite any order, so they are left alone.
export function leftFirst(s: GameState) {
  return (
    !s.judge &&
    !s.amount &&
    !s.spin?.nav &&
    (!s.parody || s.parody.turn === 1) &&
    !pledgeTurn(s) &&
    ["normal", "cz", "extra", "rush"].includes(s.mode)
  );
}
// An announcement and a running challenge keep their own course. The idle
// game waits for the first ordinary one after them.
function takePenalty(s: GameState, verdict: GameState["verdict"]) {
  if (
    (s.parody && !lastTurn(s.parody)) ||
    !s.penalty ||
    entersShrinePark(s) ||
    verdict ||
    s.hold ||
    s.rematch ||
    s.pledge ||
    !leftFirst(s)
  )
    return false;
  if (!--s.penalty) delete s.penalty;
  return true;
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
  // These two show the navigation in any zone.
  const guided: Seven | "" =
    requested === "redBell" ? "red" : requested === "blueBell" ? "blue" : "";
  const draw =
    requested === "redBell" || requested === "blueBell" ? "bell" : requested;
  const allowed =
    draw === "omen"
      ? s.mode === "normal"
      : !reserved || draw === "common" || isRole(draw);
  const force: Flag | "" = debugBuild && allowed && isFlag(draw) ? draw : "";
  const origin = force === "park" ? enterParkPreview(s, parkPreset) : undefined;
  return {
    ending,
    czPreset,
    guided,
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
    guided,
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
  const queued = s.skills?.flag;
  const skillFlag =
    !force &&
    !czPreset &&
    isFlagSkill(queued) &&
    (!byId[queued].win || canStrike(s))
      ? queued
      : undefined;
  const draw = skillFlag ? flagRoles[skillFlag] : force;
  const strike = !!skillFlag && (draw === "judge" || draw === "legend");
  const blueTurn = s.amount?.kind === "blue";
  const deciding = blueTurn || !!s.judge;
  const upperReveal = verdict?.kind === "upper";
  let role: Role =
    draw === "common"
      ? "bell"
      : draw && isRole(draw)
        ? draw
        : drawRole(
            rng(),
            s.skills?.high ? current(s, "middleChance").multiplier : undefined,
          );
  const common =
    role === "bell" &&
    (draw === "common" || (!draw && rng() < commonBellShare(s.setting)));
  const idle = !force && !skillFlag && !czPreset && takePenalty(s, verdict);
  let event: Outcome, rush: RushDraw | null | undefined, pledge: Spin["pledge"];
  if (s.mode !== "cz" && s.mode !== "extra") delete s.run;
  const section =
    (s.mode === "extra" || s.mode === "cz") &&
    (!force || isRole(force) || force === "common");
  // Only a requested result leaves the promise. A role plays within it.
  if (force && !isRole(force) && force !== "common") {
    // The award itself always comes from the last game of an omen.
    if (s.mode === "normal" && (force === "at" || force === "legend"))
      finishOmen(s, force, rng);
    else if (force === "omen")
      s.pledge = {
        ...s.pledge,
        left: pledgeGames,
        award: "at",
        omen: drawOmen(rng),
      };
    else delete s.pledge;
    if (s.pledge) role = "miss";
  }
  const stocked = drawParody(
    s,
    role,
    verdict,
    role === "bell" && !common,
    idle,
    strike || (!!force && !isRole(force) && force !== "common"),
  );
  const p = s.parody;
  const first = p?.turn === 1;
  const effect = first ? "middleCherry" : stocked ? "miss" : role;
  if (strike) {
    event = draw === "legend" ? "legend" : "judge";
    role = "miss";
  } else if (idle) {
    event = "";
  } else if (section && sessionEntry(verdict)) {
    delete s.run;
    event = "";
  } else if (section) {
    if (p?.route === "session") {
      // Keep the final part locked through the punchline, even in overtime.
      const drive = first
        ? s.mode === "extra" || rng() < driveRate(s, true)
        : !!s.run?.drive;
      s.run = {
        part: Math.min(p.turn - 1, sections.length - 1),
        locked: true,
        drive,
        clear: true,
      };
      event = lastTurn(p) ? (drive ? "legend" : "judge") : "";
    } else event = drawSection(s, lotteryRole({ role, common }), rng, czPreset);
  } else if (ending || deciding || upperReveal) {
    event = "";
  } else if (s.pledge) {
    event = drawPledge(s, s.pledge);
  } else if (first && p.route === "normal") {
    pledge = rng() < driveRate(s, true) ? "legend" : "judge";
    event = "";
  } else if (p?.route === "st") {
    rush = rushDraw(s, effect, rng);
    if (s.hold && rush?.hold && lengths.shinken - p.turn >= s.hold.left)
      rush.hold.left = s.hold.left;
    event = "";
  } else if (force === "common") {
    // A forced common bell still advances an in-progress ST story.
    if (s.mode === "rush") rush = rushDraw(s, role, rng);
    event = "";
  } else if (force && !isRole(force)) {
    switch (force) {
      case "park":
      case "omen":
        event = "";
        break;
      case "reverse":
        event = "cz";
        break;
      default:
        event = isPracticeFlag(force) ? "prelude" : force;
    }
    role =
      force === "reverse"
        ? "chance"
        : force === "park" && parkPreset?.tone === "red"
          ? "cherry"
          : "miss";
  } else if (s.mode === "rush") {
    rush = rushDraw(s, role, rng);
    event = "";
  } else event = "";
  // 中段チェリーの行き先はパート抽選で記録済み。
  const upperPass = s.mode === "extra" && event === "pass";
  if (!force && !czPreset && upperPass && rng() < driveRate(s, false))
    event = "legend";
  if (!section && !s.pledge && event === "legend" && s.mode !== "extra")
    role = "premium";
  const answer =
    role === "bell" && !common ? drawAnswer(rng, guided) : undefined;
  // Only the games that pay a bonus tell the answer. The other zones, and the
  // announcement of the first bonus, leave the bell to the player.
  const told =
    s.mode === "bonus"
      ? !blueTurn && verdict?.kind !== "opening"
      : ending || (debugBuild && !!guided && s.mode !== "legend");
  // A bonus within a live keeps the part that is playing.
  const opens =
    ["at", "pass", "top"].includes(event) ||
    (event === "judge" && (!!s.pledge || section));
  const track = opens ? (rng() < 0.5 ? "drum" : "guitar") : s.track;
  s.spin = {
    betCost,
    ...(stocked && { stocked: true as const }),
    forced: !!force || !!czPreset,
    ...(skillFlag && { skillFlag }),
    setting: s.setting,
    role,
    event,
    centers: resultCenters(role, rng),
    stopped: [],
    ...(answer && { answer }),
    nav: (told && answer?.order) || null,
    track,
    rush: rush ?? null,
    points:
      !deciding &&
      s.mode === "bonus" &&
      !currentLegend(s) &&
      verdict?.kind !== "opening" &&
      !event
        ? pointDraw(s, first ? "middleCherry" : role, rng)
        : null,
  };
  if (role === "bell" && common) s.spin.common = true;
  if (pledge) s.spin.pledge = pledge;
  if (verdict) s.spin.verdict = verdict;
  if (idle) {
    s.spin.idle = true;
    return;
  }
  if (p?.route !== "session" && sessionWin(s, event)) {
    s.spin.signal = {
      kind: s.mode === "extra" ? "extra" : s.high ? "high" : "cz",
    };
  }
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
  if (force && isPracticeFlag(force)) s.spin.cue = presetCue(s, force, rng);
  if (s.mode === "normal" && !event && !pledge && !s.pledge) {
    normalDraw(s, s.spin, rng, origin ? parkPreset : undefined, skipParkGate);
    // A song that has just been won leads to its own session.
    if ((!force || isRole(force)) && !s.spin.event && direct(s, s.spin, rng)) {
      s.spin.pledge = s.setting === 0 ? "legend" : "at";
      s.spin.omen = drawOmen(rng);
    } else if (
      s.shrine?.step === "blessed" &&
      finalSong(s) &&
      !s.spin.cue &&
      !s.spin.event
    ) {
      // Direct hits, the first song of a retry and an earned high CZ take priority.
      s.spin.event = "cz";
    }
  }
  rollLegend(s, s.spin, rng);
  const consumption = bonusConsumption(s.spin);
  if (
    !event &&
    s.mode === "bonus" &&
    !currentLegend(s) &&
    s.left <= consumption &&
    readyForFinale(s, consumption)
  )
    s.spin.afterFinale = rng() < driveRate(s, false);
  // Only a guaranteed transfer at this stop needs its own upgrade draw.
  if (
    !force &&
    !event &&
    !rush?.right &&
    !s.upper &&
    (s.upperTicket || effect === "middleCherry") &&
    ((s.mode === "rush" && (s.left === 1 || s.phase === "st") && !rush?.hold) ||
      (s.mode === "bonus" &&
        (s.phase === "st" || !s.resume) &&
        s.left <= consumption &&
        !currentLegend(s) &&
        !readyForFinale(s, consumption)))
  )
    s.spin.ticketDrive = rng() < driveRate(s, false);
}
