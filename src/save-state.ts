import { restoreSkills } from "./skills/restore.ts";
import { progress } from "./skills/progress.ts";
import { restoreDaily, validDaily } from "./daily-stage.ts";
import { restoreTalk } from "./training-room.ts";
import { restoreTalks } from "./talk-draw.ts";
import { giftLimit, livePointLimit } from "./engine/live-points.ts";
import { stLampLevels, stLampParts, validStLamps } from "./engine/st-lamps.ts";
import { isSetting } from "./engine/settings.ts";
import {
  graphLimit,
  medalDifference,
  startingMedals,
  wager,
} from "./engine/medals.ts";
import { restoreAmount, validAmount } from "./engine/bonus-amount.ts";
import { upgradeJudge, validJudge } from "./engine/live-judge.ts";
import { validStoryRight } from "./engine/judge-right.ts";
import { debugBuild } from "./build.ts";
import type {
  GameState,
  Hold,
  StLamp,
  Gift,
  Points,
  Spin,
} from "./engine/types.ts";
import { restorePremiere } from "./premiere.ts";
import { restoreScenery } from "./scenery.ts";
import { restoreShrine } from "./engine/shrine.ts";
import { validatePark } from "./engine/park.ts";
import { restoreParody } from "./engine/parody.ts";
import { restorePledge } from "./engine/pledge.ts";
import {
  restoreBoost,
  maxStageGames,
  stageLengths,
  validBoostPhase,
} from "./engine/boost.ts";
import { restoreScene } from "./scene-view.ts";
import { keepReply } from "./play-lines.ts";
import { initialMove, moveTotal } from "./engine/story-lights.ts";
import {
  isHoldStory,
  validStory,
  isMove,
  performer,
} from "./engine/hold-story.ts";
import { validateStory, rushGames } from "./engine/rush.ts";
import { validCue } from "./engine/practice.ts";
import { sanitizeMeters } from "./engine/counters.ts";
import {
  upgradeLegend,
  validLegend,
  validLegendRoll,
} from "./engine/legend.ts";
import { isInstrument } from "./engine/instruments.ts";
import { ceilings } from "./engine/ceiling.ts";
import { hasBetResult, validLive, validSummary } from "./engine/results.ts";
import { initial, roles, symbols } from "./engine/game.ts";
import { restoreBonus } from "./engine/bonus-result.ts";
import { restoreVerdict } from "./engine/verdict.ts";
import { restoreRun } from "./engine/session-run.ts";
import { restoreSession } from "./engine/session-signal.ts";
import { upgradeBell, validReels } from "./engine/reels.ts";
import { stampCapacity } from "./engine/stamp.ts";
import {
  bonusTypes,
  finaleGames,
  isRole,
  modes,
  outcomes,
  phases,
  productionSetting,
} from "./engine/rules.ts";

const enabled = (v: unknown) => v === true;
const uint = (n: unknown): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
function centers(ids: unknown) {
  return (
    Array.isArray(ids) &&
    ids.length === 3 &&
    ids.every((n) => uint(n) && n < symbols.length)
  );
}
function order(ids: unknown) {
  return (
    Array.isArray(ids) &&
    new Set(ids).size === ids.length &&
    ids.every((n) => uint(n) && n < 3)
  );
}
const small = (v: unknown, limit: number) => uint(v) && v < limit;
const record = (value: unknown) =>
  !!value && typeof value === "object" && !Array.isArray(value);
function validHold(hold?: Hold | null) {
  if (!hold) return true;
  // Keep an in-progress wager when an older save paired a move with a
  // different colour. Both sides of a pending stop use the same mapping.
  const { move, total, story } = hold;
  if (
    isMove(move) &&
    move !== 9 &&
    performer(move) === story &&
    total &&
    [2, 3, 4].includes(total) &&
    (hold.pursuit || moveTotal(move) !== total)
  ) {
    hold.move = hold.pursuit
      ? 9
      : initialMove(
          total,
          story === "answer" ? 90 : story === "count" ? 40 : 0,
        );
    hold.story = performer(hold.move);
  }
  return validStory(hold) && [-1, 0, 1, 2, 3].includes(hold.part);
}
function validRematch(s: Pick<GameState, "rematch" | "mode" | "hold">) {
  const r = s.rematch;
  return (
    !r ||
    (record(r) &&
      s.mode === "rush" &&
      !s.hold &&
      isHoldStory(r.story) &&
      [-1, 0, 1, 2, 3].includes(r.part) &&
      (r.right === undefined || validStoryRight(r.right)) &&
      Object.keys(r).every((k) => ["story", "part", "right"].includes(k)))
  );
}
function validStLamp(stLamp: StLamp) {
  return (
    record(stLamp) &&
    (stLamp.kind === "double" ||
      (stLamp.kind === "lamp" &&
        small(stLamp.part, stLampParts.length) &&
        stLampLevels.some((level) => level > 0 && level === stLamp.level)))
  );
}
function validGift(gift: Gift) {
  if (!record(gift)) return false;
  const { tone, reward } = gift;
  if (tone === "max") return reward === "max";
  if (tone === "special") return reward === "max" || reward === null;
  if (tone === "white" && reward === null) return true;
  return (
    (tone === "red" || tone === "white") &&
    !!reward &&
    reward !== "max" &&
    validStLamp(reward)
  );
}
function validPoints(points: Points) {
  if (
    !record(points) ||
    !Array.isArray(points.gifts) ||
    points.gifts.length > 3
  )
    return false;
  return (
    [0, 5, 10, 20, 30, 50, 100, 150, 200, 300].includes(points.gain) &&
    (points.accelerate === undefined ||
      typeof points.accelerate === "boolean") &&
    points.gifts.every(validGift)
  );
}
function validStamp(n: unknown) {
  return n == null || small(n, stampCapacity);
}
// Only a bell with a stop order has an answer, and the navigation repeats it.
function validBell({ role, common, answer, nav }: Spin) {
  if (role !== "bell" || common) return answer === undefined && nav === null;
  return (
    record(answer) &&
    order(answer?.order) &&
    answer?.order.length === 3 &&
    answer.order[0] !== 0 &&
    ["red", "blue"].includes(answer.seven) &&
    (nav === null ||
      (Array.isArray(nav) &&
        nav.length === 3 &&
        nav.every((n, i) => n === answer.order[i])))
  );
}
function validRoll(roll: Spin) {
  const { points, rush } = roll;
  return (
    typeof roll.forced === "boolean" &&
    (roll.betCost === 0 || roll.betCost === wager) &&
    isSetting(roll.setting) &&
    (roll.afterFinale == null || typeof roll.afterFinale === "boolean") &&
    (roll.boostView === undefined || validBoostPhase(roll.boostView)) &&
    (roll.boost == null ||
      (roll.boostView !== undefined &&
        (roll.forced && roll.event === "boost"
          ? uint(roll.boost) && roll.boost > 0 && roll.boost <= maxStageGames
          : stageLengths.includes(roll.boost)))) &&
    (roll.ticketDrive === undefined || typeof roll.ticketDrive === "boolean") &&
    (roll.common == null ||
      (typeof roll.common === "boolean" && roll.role === "bell")) &&
    validBell(roll) &&
    (roll.idle === undefined ||
      (roll.idle && !roll.event && !rush && !points && !roll.cue)) &&
    validCue(roll.cue) &&
    validStamp(roll.stamps) &&
    (points === null || validPoints(points)) &&
    (roll.opens === undefined || roll.opens) &&
    (rush === null ||
      (record(rush) &&
        validHold(rush.hold) &&
        (rush.right === undefined ||
          (rush.final === true && !rush.hold && validStoryRight(rush.right))) &&
        (rush.up == null || typeof rush.up === "boolean") &&
        (rush.final == null || typeof rush.final === "boolean"))) &&
    outcomes.includes(roll.event) &&
    isInstrument(roll.track)
  );
}

function restoreLiveHistory(s: GameState) {
  if (!validLive(s)) s.live = null;
  if (
    !Array.isArray(s.lives) ||
    s.lives.length > 10 ||
    !s.lives.every(validSummary)
  )
    s.lives = [];
}

function restoreProgress(s: GameState, saved: GameState) {
  if (
    s.mode === "finale" &&
    (typeof s.finaleDrive !== "boolean" ||
      !small(s.left, finaleGames + 1) ||
      !small(s.resume, rushGames.main + 1) ||
      !s.resume ||
      s.judge ||
      s.amount ||
      (s.spin && (!s.left || s.spin.event || s.spin.rush || s.spin.points)))
  )
    throw Error("invalid finale");
  upgradeJudge(s);
  upgradeLegend(s);
  if (!validLegend(s)) throw Error("invalid legend");
  restoreLiveHistory(s);
  s.upperTicket = enabled(s.upperTicket);

  if (
    !(s.ceiling === null || ceilings.includes(s.ceiling)) ||
    !small(s.boost, maxStageGames + 1)
  )
    throw Error("invalid zone");
  if (!validCue(s.cue) || !validStamp(s.stamps) || !validHold(s.hold))
    throw Error("invalid phase data");
  if (!validRematch(s)) throw Error("invalid story rematch");
  if (!validStLamps(s.stLamps)) throw Error("invalid lamps");
  if (!phases.includes(s.phase) || !bonusTypes.includes(s.bonusType))
    throw Error("invalid bonus");
  if (
    !small(s.points, livePointLimit + 1) ||
    !small(s.accel, 3) ||
    !small(s.accelLeft, 6) ||
    !Array.isArray(s.boxes) ||
    s.boxes.length > giftLimit ||
    !s.boxes.every(validGift)
  )
    throw Error("invalid rewards");
  if (typeof s.message !== "string") s.message = "";
  // A song lost before the caption was renamed. Only normal play stores it.
  if (s.mode === "normal")
    s.message = s.message.replace(/^チャレンジ失敗/, "もう一歩…");
  if (typeof s.lastClip !== "string") s.lastClip = "";
  if (
    !s.judge &&
    (s.verdict?.kind === "judge" ||
      s.bonusNotice?.kind === "judge" ||
      s.spin?.verdict?.kind === "judge")
  )
    throw Error("missing live judge");
  restoreVerdict(s, saved);
}

function restoreCabinet(s: GameState) {
  for (const name of [
    "returning",
    "common",
    "replay",
    "high",
    "upper",
    "doubleNext",
  ] as const)
    if (typeof s[name] !== "boolean") throw Error("invalid switch");
  for (const name of [
    "coins",
    "loan",
    "games",
    "hits",
    "at",
    "cz",
    "left",
    "since",
    "pay",
    "chain",
    "totalIn",
    "totalOut",
    "top",
    "extra",
    "legends",
    "finales",
    "forced",
    "best",
    "earned",
    "resume",
  ] as const)
    if (!uint(s[name])) throw Error(name);
  if (
    !debugBuild &&
    BigInt(s.coins) !==
      BigInt(startingMedals) +
        BigInt(s.loan) +
        BigInt(s.totalOut) -
        BigInt(s.totalIn) -
        BigInt(s.skills?.spent ?? 0)
  )
    throw Error("invalid medal balance");
  if (!modes.includes(s.mode) || !centers(s.centers) || !isSetting(s.setting))
    throw Error("invalid cabinet");
  if (typeof s.bet !== "boolean" || (s.bet && (s.replay || s.spin)))
    throw Error("invalid bet");
  s.vibrate = enabled(s.vibrate);
  s.skipParody = enabled(s.skipParody);
  if (s.spin) {
    const { role, stopped } = s.spin;
    if (order(stopped)) upgradeBell(s);
    if (
      !validRoll(s.spin) ||
      !validLegendRoll(s) ||
      typeof role !== "string" ||
      !Object.hasOwn(roles, role) ||
      !centers(s.spin.centers) ||
      !order(stopped) ||
      stopped.length >= 3
    )
      throw Error("invalid spin");
  }
  if (
    !debugBuild &&
    ((!s.skills && s.setting !== productionSetting) ||
      (s.setting === 7 && !s.skills?.levels.goldKey) ||
      (s.setting === 0 && !s.skills?.levels.darkKey) ||
      s.forced !== 0 ||
      (s.judge && s.judge.setting !== s.setting) ||
      (s.spin &&
        (s.spin.forced ||
          s.spin.setting !== s.setting ||
          s.spin.sessionOrigin !== undefined)))
  )
    throw Error("invalid production state");
  if (
    !Array.isArray(s.graph) ||
    !s.graph.length ||
    s.graph.length > graphLimit ||
    !s.graph.every(Number.isSafeInteger)
  )
    s.graph = [medalDifference(s)];
  if (
    !Array.isArray(s.history) ||
    s.history.length > 30 ||
    s.history.some(
      (h) =>
        !h ||
        typeof h.label !== "string" ||
        !uint(h.g) ||
        !Number.isSafeInteger(h.diff),
    )
  )
    s.history = [];
  if (!isRole(s.lastRole)) s.lastRole = "";
}

function restorePendingPlay(s: GameState, saved: GameState) {
  if (!isInstrument(s.track)) s.track = "drum";
  if (Number.isSafeInteger(saved.penalty) && saved.penalty! > 0)
    s.penalty = saved.penalty;
  validatePark(s);
  restorePledge(s, saved);
  restoreBoost(s);
  restoreTalk(s, saved);
  validateStory(s);
  restoreBonus(s, saved);
  restoreAmount(s);
  if (!validJudge(s) || !validAmount(s)) throw Error("invalid live judge");
  restoreTalks(s, saved);
  restoreScenery(s, saved);
  restorePremiere(s, saved);
}

function restoreDisplay(s: GameState, saved: GameState) {
  restoreScene(s, saved.scene);
  s.resultBet = enabled(s.resultBet) && (s.bet || s.replay) && hasBetResult(s);
  keepReply(s, saved.reply);
}

export function restoreGameState(saved: GameState | undefined) {
  if (!saved || !uint(saved.coins) || !uint(saved.games))
    throw Error("missing state");
  const s = initial(validDaily(saved.daily) ? saved.daily : undefined);
  // Only restore state fields the game actually understands. User text stays
  // out of markup, including event labels from other devices.
  for (const name of Object.keys(s)) {
    if (name === "daily" && !validDaily(saved.daily)) continue;
    if (!Object.hasOwn(saved, name)) throw Error("missing state field");
    Reflect.set(s, name, Reflect.get(saved, name));
  }
  s.daily = restoreDaily(s.daily);
  s.meters = sanitizeMeters(saved.meters);
  restoreSkills(s, saved);
  restoreProgress(s, saved);
  restoreParody(s, saved);
  restoreCabinet(s);
  // Start tracking the old loan balance before the first resumed wager.
  if (!s.skills && s.loan) progress(s);
  if (saved.liveEnded === true) s.liveEnded = true;
  restoreShrine(s, saved.shrine);
  restoreRun(s, saved);
  restoreSession(s, saved);
  if (!validReels(s, saved.positions)) throw Error("invalid reels");
  restorePendingPlay(s, saved);
  restoreDisplay(s, saved);
  return s;
}
