import { progress, settleSkills } from "../skills/progress.ts";
import {
  beginDaily,
  completeDaily,
  newDaily,
  prepareDaily,
  turnOuting,
} from "../daily-stage.ts";
import {
  graphInterval,
  graphLimit,
  loanMedals,
  medalDifference,
  needsMedals,
  payWager,
  startingMedals,
  wager,
} from "./medals.ts";
import { visitingShrine } from "./shrine.ts";
import { normalCeiling } from "./ceiling.ts";
import { startBlueAmount, stopBlueTurn } from "./bonus-amount.ts";
import { climbStop, closeClimb } from "./legend.ts";
import type { ParkPreset } from "./park.ts";
import { drawPremiere } from "../premiere.ts";
import { settleScenery } from "../scenery.ts";
import { chooseTalk } from "../talk-draw.ts";
import { debugBuild } from "../build.ts";
import { countPreset } from "./session-cz.ts";
import type { Flag, Random, GameState, Spin } from "./types.ts";
import { beforeStop, afterStop } from "./counters.ts";
import { awaitsJudge } from "./live-judge.ts";
import { hasBetResult } from "./results.ts";
import { baseStLamps } from "./rush.ts";
import { announcedVictory, moveRim } from "./hold-story.ts";
import {
  land,
  completeReels,
  beginReels,
  homePositions,
  homeCenters,
} from "./reels.ts";
import { defaultSetting, productionSetting, isBonus } from "./rules.ts";
import { finalContest, showVerdict, settleVerdict } from "./verdict.ts";
import {
  activeBonus,
  markOpening,
  openingAward,
  settleBonus,
} from "./bonus-result.ts";
import {
  advanceGame,
  leaveFinale,
  paySpin,
  prepareDriveJudge,
  rewriteStoryFailure,
} from "./settlement.ts";
import { drawSpin, leftFirst, prepareSpinDraw } from "./spin-draw.ts";
export { roles, flags, symbols } from "./rules.ts";
export function initial(daily = newDaily()): GameState {
  return {
    daily,
    coins: startingMedals,
    loan: 0,
    games: 0,
    at: 0,
    hits: 0,
    cz: 0,
    since: 0,
    ceiling: normalCeiling,
    returning: false,
    park: null,
    boost: 0,
    boostView: "",
    common: false,
    mode: "normal",
    left: 0,
    centers: homeCenters(),
    positions: homePositions.slice(),
    lastRole: "",
    verdict: null,
    resultNotice: null,
    bonusNotice: null,
    resultBet: false,
    bonusProgress: null,
    bonusResult: null,
    judge: null,
    amount: null,
    amountResult: null,
    replay: false,
    pay: 0,
    spin: null,
    message: "",
    setting: debugBuild ? defaultSetting : productionSetting,
    phase: "",
    points: 0,
    accel: 0,
    accelLeft: 0,
    boxes: [],
    stLamps: baseStLamps(),
    doubleNext: false,
    hold: null,
    rematch: null,
    chain: 0,
    upper: false,
    high: false,
    upperTicket: false,
    track: "drum",
    resume: 0,
    earned: 0,
    best: 0,
    live: null,
    lives: [],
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
    finales: 0,
    finaleDrive: false,
    stamps: null,
    cue: null,
    bet: false,
    vibrate: false,
    skipParody: false,
    meters: {},
  };
}
function exclusive(s: GameState) {
  return s.judge?.step === "ready" || awaitsJudge(s);
}
export function maxBet(s: GameState) {
  if (s.spin || visitingShrine(s) || exclusive(s) || s.resultBet) return false;
  const result = hasBetResult(s);
  if (s.bet || s.replay) {
    if (!result) return false;
  } else {
    if (needsMedals(s)) return false;
    s.bet = true;
    payWager(s);
    s.pay = 0;
  }
  s.resultBet = result;
  return true;
}
export function start(
  s: GameState,
  requested: Flag | "" = "",
  rng: Random = Math.random,
  parkPreset?: ParkPreset,
  skipParkGate = false,
) {
  if (s.spin || visitingShrine(s) || exclusive(s) || needsMedals(s))
    return false;
  const award = openingAward(s);
  prepareDaily(s);
  leaveFinale(s);
  const draw = prepareSpinDraw(s, requested, parkPreset, skipParkGate);
  const betCost = s.replay ? 0 : wager;
  if (!s.replay && !s.bet) {
    payWager(s);
  }
  if (s.mode !== "bonus") s.boxes = [];
  s.bet = false;
  s.replay = false;
  s.pay = 0;
  s.message = "";
  s.lastClip = "";
  s.common = false;
  s.lastRole = "";
  s.resultBet = false;
  closeClimb(s);
  const verdict = beginReels(s);
  s.bonusResult = null;
  s.amountResult = null;
  if (s.judge?.step === "seven") {
    const { kind } = s.judge;
    s.judge = null;
    if (kind === "blue") startBlueAmount(s);
  }
  showVerdict(s, verdict);
  drawSpin(s, draw, { betCost, verdict }, rng);
  markOpening(s, award);
  rewriteStoryFailure(s, verdict);
  beginDaily(s);
  settleScenery(s);
  drawPremiere(s);
  chooseTalk(s);
  turnOuting(s);
  return true;
}
export function stop(
  s: GameState,
  i: number,
  elapsed?: number,
  afterSettlement?: (s: GameState) => void,
) {
  const spin = s.spin;
  if (!spin || ![0, 1, 2].includes(i) || spin.stopped.includes(i)) return false;
  land(s, i, elapsed);
  if (i && !spin.stopped.length && leftFirst(s))
    s.penalty = (s.penalty ?? 0) + 1;
  spin.stopped.push(i);
  if (s.amount?.kind === "blue") stopBlueTurn(s, spin);
  else climbStop(s, spin);
  if (spin.stopped.length === 3) finishSpin(s, spin, afterSettlement);
  return true;
}
function finishSpin(
  s: GameState,
  spin: Spin,
  afterSettlement?: (s: GameState) => void,
) {
  completeDaily(s);
  s.lastRole = completeReels(s, spin);
  s.spin = null;
  s.games++;
  const result = beforeStop(s, spin);
  countPreset(s, spin);
  const contest = finalContest(s, spin);
  const stamp = contest === "song" && s.stamps === null && spin.stamps === 0;
  // 甘党神拳 uses HOLD for the award draw only. Its confirmation has no ST move.
  const challenge =
    spin.rush?.final && s.parody?.route !== "st" ? s.hold : null;
  const bonus = activeBonus(s);
  paySpin(s, spin);
  advanceGame(s, spin);
  s.verdict = settleVerdict(s, contest, stamp);
  if (s.verdict?.won && spin.signal) {
    s.verdict.session = spin.signal;
  }
  if (
    challenge?.story &&
    s.verdict &&
    (s.verdict.won
      ? s.verdict.kind === "judge" || isBonus(s.verdict.kind)
      : s.verdict.kind === "hold")
  ) {
    s.verdict.story = challenge.story;
    s.verdict.rim = moveRim(challenge);
    if (challenge.move) s.verdict.move = challenge.move;
    if (announcedVictory(challenge)) s.verdict.guaranteed = true;
  }
  settleBonus(s, spin, bonus);
  afterStop(s, result);
  settleSkills(s, spin);
  if (s.verdict?.kind === "legend") prepareDriveJudge(s, spin.setting);
  afterSettlement?.(s);
  if (s.shrine && (s.at || s.hits)) delete s.shrine;
  recordGraph(s);
}
function recordGraph(s: GameState) {
  if (s.games % graphInterval === 0) {
    s.graph.push(medalDifference(s));
    if (s.graph.length > graphLimit) s.graph.shift();
  }
}
export function broke(s: GameState) {
  return !s.spin && !exclusive(s) && needsMedals(s);
}
export function borrow(s: GameState) {
  if (broke(s)) {
    progress(s).borrowed += loanMedals;
    s.loan += loanMedals;
    s.coins += loanMedals;
  }
}
