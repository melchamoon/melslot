import { startAmount, startBlueTurn, stopBlueTurn } from "./bonus-amount.ts";
import { enterParkPreview, type ParkPreset } from "./park.ts";
import { isPracticeFlag, presetCue } from "./practice.ts";
import { debugBuild } from "../build.ts";
import { takeCZ, sessionDraw, sessionEffect } from "./session-cz.ts";
import type {
  Role,
  Flag,
  Random,
  Mode,
  Outcome,
  RushDraw,
  GameState,
} from "./types.ts";
import { beforeStop, afterStop, countPushRound } from "./counters.ts";
import { currentLegend, rollLegend } from "./legend.ts";
import { nextCeiling, direct, normalDraw, commonBell } from "./normal.ts";
import { readyForFinale } from "./results.ts";
import { soloFor } from "./attack.ts";
import { baseSkills, rushDraw } from "./rush.ts";
import { pointDraw, prologueSkill } from "./gifts.ts";
import {
  land,
  strips,
  stopCount,
  completeReels,
  beginReels,
  homePositions,
  homeCenters,
} from "./reels.ts";
import { defaultSetting, roles, isBonus, isRole, isFlag } from "./rules.ts";
import { finalContest, showVerdict, settleVerdict } from "./verdict.ts";
import { activeBonus, settleBonus } from "./bonus-result.ts";
import { settle, finishLegacyDraw } from "./settlement.ts";
export { roles, flags, symbols } from "./rules.ts";
export function initial(): GameState {
  return {
    coins: 500,
    loan: 0,
    games: 0,
    at: 0,
    hits: 0,
    cz: 0,
    since: 0,
    ceiling: 850,
    returning: false,
    park: null,
    boost: 0,
    boostView: "",
    secret: false,
    common: false,
    mode: "normal",
    left: 0,
    centers: homeCenters(),
    positions: homePositions.slice(),
    lastRole: "",
    verdict: null,
    resultNotice: null,
    bonusNotice: null,
    bonusProgress: null,
    bonusResult: null,
    judge: null,
    amount: null,
    amountResult: null,
    replay: false,
    pay: 0,
    spin: null,
    message: "",
    setting: defaultSetting,
    phase: "",
    points: 0,
    accel: 0,
    accelLeft: 0,
    boxes: [],
    skills: baseSkills(),
    doubleNext: false,
    hold: null,
    attack: null,
    chain: 0,
    upper: false,
    high: false,
    passed: false,
    czAnnounced: false,
    czActor: "",
    upperTicket: false,
    legacyUpgrade: false,
    track: "drum",
    resume: 0,
    earned: 0,
    best: 0,
    live: null,
    lives: [],
    retry: false,
    bonusType: "",
    totalIn: 0,
    totalOut: 0,
    forced: 0,
    extra: 0,
    top: 0,
    legends: 0,
    legend: null,
    history: [],
    graph: [0],
    lastClip: "",
    movies: {},
    stamps: null,
    cue: null,
    rhythm: true,
    mirror: false,
    scrollRate: 1,
    manualBet: false,
    bet: false,
    vibrate: false,
    subtitles: "on",
    moviesMode: "all",
    signal: "normal",
    setlist: "auto",
    timing: 0,
    scores: {},
    records: {},
    meters: {},
  };
}
const orders = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
];
function draw(mode: Mode, r: number): Role {
  if ((r -= 1 / 16384) < 0) return "middleCherry";
  if ((r -= 1 / 728.2) < 0) return "strong";
  if ((r -= 1 / 89.2) < 0) return "cherry";
  if ((r -= 1 / 89.2) < 0) return "melon";
  if ((r -= 1 / 50.3) < 0) return "chance";
  if ((r -= 1 / 7.3) < 0) return "replay";
  if (r < (mode === "bonus" || mode === "legend" ? 0.726 : 0.061))
    return "bell";
  return "miss";
}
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
function exclusive(s: GameState) {
  return s.judge?.step === "ready" || s.amount?.kind === "double";
}
export function maxBet(s: GameState) {
  if (
    s.spin ||
    exclusive(s) ||
    s.bet ||
    s.replay ||
    s.coins < 3 ||
    (s.attack && !s.verdict)
  )
    return false;
  s.bet = true;
  s.coins -= 3;
  s.totalIn += 3;
  s.pay = 0;
  return true;
}
export function start(
  s: GameState,
  requested: Flag | "" = "",
  rng: Random = Math.random,
  parkPreset?: ParkPreset,
) {
  if (
    s.spin ||
    exclusive(s) ||
    (s.attack && !s.verdict) ||
    (!s.bet && !s.replay && s.coins < 3)
  )
    return false;
  if (!debugBuild) s.setting = defaultSetting;
  if (s.legacyUpgrade) finishLegacyDraw(s, rng());
  const reserved = !!s.judge || !!s.amount;
  const czPreset = debugBuild && !reserved ? takeCZ(s) : undefined;
  const allowed =
    !reserved ||
    requested === "common" ||
    (isRole(requested) && !isBonus(requested));
  const force = debugBuild && allowed && isFlag(requested) ? requested : "";
  const origin = force === "park" ? enterParkPreview(s, parkPreset) : undefined;
  const betCost = s.replay ? 0 : 3;
  if (!s.replay && !s.bet) {
    s.coins -= 3;
    s.totalIn += 3;
  }
  if (s.mode !== "bonus") s.boxes = [];
  s.retry = false;
  s.bet = false;
  s.replay = false;
  s.pay = 0;
  s.message = "";
  s.lastClip = "";
  s.common = false;
  s.lastRole = "";
  const verdict = beginReels(s);
  s.bonusResult = null;
  s.amountResult = null;
  if (s.judge?.step === "seven") {
    const { kind, middle } = s.judge;
    s.judge = null;
    if (kind === "double" || kind === "blue") {
      startAmount(s, kind, rng, kind === "double" && middle ? 350 : 100);
      if (kind === "double") {
        showVerdict(s, null);
        countPushRound(s, betCost);
        recordGraph(s);
        return true;
      }
    }
  } else if (s.judge && !verdict) s.judge.step = "live";
  showVerdict(s, verdict);
  if (s.ceiling === null) s.ceiling = nextCeiling(s.setting, rng());
  if (force || czPreset) s.forced++;
  let revive = false;
  const blueTurn = s.amount?.kind === "blue";
  const deciding = blueTurn || !!s.judge;
  let role =
    force && isRole(force) ? force : draw(blueTurn ? "rush" : s.mode, rng());
  let event: Outcome, rush: RushDraw | null | undefined;
  if (deciding) {
    if (force === "common") role = "bell";
    event = "";
  } else if (force === "common" && s.mode === "rush") {
    // A forced common bell still advances an in-progress ST story.
    role = "bell";
    rush = rushDraw(s, role, rng);
    event = rush?.event ?? "";
  } else if (force && !isRole(force)) {
    switch (force) {
      case "countdown":
        event = "double";
        break;
      case "park":
      case "common":
        event = "";
        break;
      case "lock":
        event = "at";
        break;
      case "reverse":
        event = "cz";
        break;
      default:
        event = isPracticeFlag(force) ? "prelude" : force;
    }
    role =
      force === "common" ? "bell" : force === "reverse" ? "chance" : "miss";
  } else if (role === "middleCherry" && s.mode !== "rush")
    event = cherryAward(s, rng);
  else if (isBonus(role)) event = role;
  else if (s.mode === "rush") {
    rush = rushDraw(s, role, rng);
    event = rush?.event || "";
  } else if (s.mode === "normal") event = direct(s, rng) ? "at" : "";
  else if (s.mode === "cz" || s.mode === "extra") {
    const outcome = sessionDraw(s, role, rng, czPreset);
    event = outcome.event;
    revive = !!outcome.revive;
  } else event = "";
  // 中段チェリーの直行分は cherryAward で決定済み。
  const upperPass = s.mode === "extra" && event === "pass";
  if (!force && !czPreset && upperPass && rng() < 1 / 32) event = "legend";
  if (role !== "middleCherry") {
    if (event === "legend" && s.mode !== "extra") role = "premium";
    else if (isBonus(event) && !rush?.final) role = event;
  }
  const common =
    force === "common" ||
    (blueTurn && !force && role === "bell" && commonBell(s, rng));
  const nav =
    (s.mode === "bonus" || s.mode === "legend") && role === "bell" && !common
      ? orders[Math.floor(rng() * 6)]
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
    attack: soloFor(
      event,
      force,
      rng,
      rush?.final && s.hold?.middle ? "middleCherry" : role,
      () => draw("bonus", rng()),
    ),
    points:
      !deciding &&
      s.mode === "bonus" &&
      !currentLegend(s) &&
      s.bonusType !== "opening" &&
      !event
        ? pointDraw(s, role, rng)
        : null,
  };
  if (verdict) s.spin.verdict = verdict;
  if (deciding) {
    if (common) s.spin.common = true;
    if (blueTurn) startBlueTurn(s, s.spin, rng);
    return true;
  }
  if (event === "boost") {
    s.spin.boost = 32;
    s.spin.secret = false;
    s.spin.boostView = "first";
  }
  if (upperPass) s.spin.upperDrawn = true;
  if (czPreset) s.spin.sessionOrigin = czPreset.origin;
  if (origin) s.spin.sessionOrigin = origin;
  if (s.mode === "bonus" && s.bonusType === "opening" && !event) {
    const skill = prologueSkill(s, role, rng);
    if (skill) s.spin.openingSkill = skill;
  }
  if (force && isPracticeFlag(force)) s.spin.cue = presetCue(s, force, rng);
  if (s.mode === "normal" && !event)
    normalDraw(s, s.spin, rng, origin ? parkPreset : undefined);
  rollLegend(s, s.spin, rng);
  if (
    !event &&
    s.mode === "bonus" &&
    !currentLegend(s) &&
    s.left <= 15 &&
    readyForFinale(s, 15)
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
        s.left <= roles[role][1] &&
        !currentLegend(s) &&
        !readyForFinale(s, roles[role][1])))
  )
    s.spin.ticketDrive = rng() < 1 / 32;
  if (
    force === "common" ||
    (!force &&
      (s.mode === "normal" || s.mode === "cz") &&
      role === "bell" &&
      commonBell(s, rng))
  )
    s.spin.common = true;
  if (force === "lock") s.spin.lock = 3;
  else if ((s.mode === "cz" || s.mode === "extra") && (!force || isRole(force)))
    sessionEffect(s, s.spin, rng, revive, czPreset);
  return true;
}
export function stop(s: GameState, i: number, elapsed?: number) {
  const spin = s.spin;
  if (!spin || ![0, 1, 2].includes(i) || spin.stopped.includes(i)) return false;
  // Direct STOP collects every remaining PUSH. The full award is already
  // included in the balance, so collecting it cannot change this draw.
  s.attack = null;
  land(s, i, elapsed);
  spin.stopped.push(i);
  if (s.amount?.kind === "blue") stopBlueTurn(s, spin);
  if (spin.stopped.length !== 3) return true;
  s.lastRole = completeReels(s, spin);
  s.spin = null;
  s.games++;
  const result = beforeStop(s, spin);
  const contest = finalContest(s, spin);
  const stamp = contest === "song" && !!s.cue?.card && spin.stamps === 0;
  const challenge = spin.rush?.final ? s.hold : null;
  const bonus = activeBonus(s);
  settle(s, spin);
  s.verdict = settleVerdict(s, contest, stamp);
  if (
    challenge?.story &&
    s.verdict &&
    (s.verdict.won
      ? s.verdict.kind === "judge" || isBonus(s.verdict.kind)
      : s.verdict.kind === "hold")
  ) {
    s.verdict.story = challenge.story;
    if (challenge.guaranteed) s.verdict.guaranteed = true;
  }
  settleBonus(s, spin, bonus);
  afterStop(s, result);
  if (s.lastClip && !s.judge)
    s.movies[s.lastClip] = (s.movies[s.lastClip] || 0) + 1;
  recordGraph(s);
  return true;
}
function recordGraph(s: GameState) {
  if (s.games % 10 === 0) {
    s.graph.push(s.coins - 500 - s.loan);
    if (s.graph.length > 201) s.graph.shift();
  }
}
export function broke(s: GameState) {
  return (
    !s.spin &&
    !exclusive(s) &&
    !s.bet &&
    (!s.attack || !!s.verdict) &&
    !s.replay &&
    s.coins < 3
  );
}
export function borrow(s: GameState) {
  if (broke(s)) {
    s.loan += 500;
    s.coins += 500;
  }
}
