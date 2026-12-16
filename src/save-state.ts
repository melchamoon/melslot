import { giftLimit } from "./engine/live-points.ts";
import { skillLevels, skillParts, validSkills } from "./engine/skills.ts";
import { isSetting } from "./engine/settings.ts";
import { graphLimit, medalDifference, wager } from "./engine/medals.ts";
import { validAmount } from "./engine/bonus-amount.ts";
import { validJudge } from "./engine/live-judge.ts";
import { validStoryRight } from "./engine/judge-right.ts";
import { debugBuild } from "./build.ts";
import { lockCabinet } from "./release.ts";
import type {
  GameState,
  Hold,
  Skill,
  Gift,
  Points,
  Spin,
} from "./engine/types.ts";
import { validatePark } from "./engine/park.ts";
import {
  restoreBoost,
  maxStageGames,
  stageLengths,
  validBoostPhase,
} from "./engine/boost.ts";
import { restoreScene } from "./scene-view.ts";
import { keepReply } from "./play-lines.ts";
import { isHoldStory, validStory } from "./engine/hold-story.ts";
import { restoreStory, rushGames } from "./engine/rush.ts";
import { validCue } from "./engine/practice.ts";
import { sanitizeMeters } from "./engine/counters.ts";
import { validLegendRoll, validLegend } from "./engine/legend.ts";
import { isInstrument } from "./engine/instruments.ts";
import { ceilings } from "./engine/ceiling.ts";
import { hasBetResult, validLive, validSummary } from "./engine/results.ts";
import { finaleCount } from "./scene-readout.ts";
import { initial, roles, symbols } from "./engine/game.ts";
import { restoreBonus } from "./engine/bonus-result.ts";
import { restoreVerdict } from "./engine/verdict.ts";
import { freezeColors } from "./engine/session-cz.ts";
import { restoreReels } from "./engine/reels.ts";
import { stampCapacity } from "./engine/stamp.ts";
import { bonusTypes, isRole, modes, outcomes, phases } from "./engine/rules.ts";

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
  return !hold || (validStory(hold) && [-1, 0, 1, 2, 3].includes(hold.part));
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
      (r.overturn === undefined || enabled(r.overturn)) &&
      Object.keys(r).every((k) => ["story", "part", "overturn"].includes(k)))
  );
}
function validSkill(skill: Skill) {
  return (
    record(skill) &&
    (skill.kind === "double" ||
      (skill.kind === "lamp" &&
        small(skill.part, skillParts.length) &&
        skillLevels.some((level) => level > 0 && level === skill.level)))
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
    validSkill(reward)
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
function validFreeze(color: unknown) {
  return color === undefined || freezeColors.some((c) => c === color);
}
function validRoll(roll: Spin) {
  const { points, rush } = roll;
  return (
    typeof roll.forced === "boolean" &&
    (roll.betCost === 0 || roll.betCost === wager) &&
    isSetting(roll.setting) &&
    (roll.afterFinale == null || typeof roll.afterFinale === "boolean") &&
    (roll.revive === undefined ||
      (typeof roll.revive === "boolean" &&
        roll.revive &&
        ["pass", "legend"].includes(roll.event))) &&
    validFreeze(roll.freeze) &&
    validFreeze(roll.nextFreeze) &&
    (roll.boostView === undefined || validBoostPhase(roll.boostView)) &&
    (roll.boost == null ||
      (roll.forced && roll.event === "boost"
        ? uint(roll.boost) && roll.boost > 0 && roll.boost <= maxStageGames
        : stageLengths.includes(roll.boost))) &&
    (roll.ticketDrive === undefined || typeof roll.ticketDrive === "boolean") &&
    (roll.common == null ||
      (typeof roll.common === "boolean" && roll.role === "bell")) &&
    validCue(roll.cue) &&
    validStamp(roll.stamps) &&
    (!points || validPoints(points)) &&
    (roll.openingSkill === undefined || validSkill(roll.openingSkill)) &&
    (!rush ||
      (record(rush) &&
        validHold(rush.hold) &&
        (rush.right === undefined ||
          (rush.final === true && !rush.hold && validStoryRight(rush.right))) &&
        (rush.up == null || typeof rush.up === "boolean") &&
        (rush.final == null || typeof rush.final === "boolean"))) &&
    (roll.event == null || outcomes.includes(roll.event)) &&
    (roll.track == null || isInstrument(roll.track))
  );
}

function restoreSessionOrigin(s: GameState) {
  // Restore the previous zone before validating mode-specific data. Treat
  // each restored field exactly like the corresponding ordinary save field.
  if (!debugBuild && s.spin?.sessionOrigin !== undefined) {
    if (
      !s.spin.forced ||
      !validRoll(s.spin) ||
      !(
        ["cz", "extra"].includes(s.mode) ||
        (s.mode === "normal" && s.spin.park)
      )
    )
      throw Error("invalid session roll");
    lockCabinet(s);
  }
}

function restoreLiveHistory(s: GameState) {
  if (!validLive(s)) s.live = null;
  if (
    !Array.isArray(s.lives) ||
    s.lives.length > 10 ||
    !s.lives.every(validSummary)
  )
    s.lives = [];
  // Keep the financial history while dropping retired rhythm statistics.
  if (s.live) {
    const { game, anchor, spent, best, missed } = s.live;
    s.live = {
      game,
      anchor,
      spent,
      best,
      ...(missed === undefined ? {} : { missed }),
    };
  }
  s.lives = s.lives.map(({ end, games, paid, net, chain, upper, best }) => ({
    end,
    games,
    paid,
    net,
    chain,
    upper,
    best,
  }));
}

function restoreProgress(s: GameState, saved: GameState) {
  if (
    s.mode === "finale" &&
    (typeof s.finaleDrive !== "boolean" ||
      ![0, 1].includes(s.left) ||
      !small(s.resume, rushGames.main + 1) ||
      !s.resume ||
      s.judge ||
      s.amount ||
      (s.spin && (!s.left || s.spin.nav || s.spin.event || s.spin.rush)))
  )
    throw Error("invalid finale");
  if (!validLegend(s)) throw Error("invalid legend");
  restoreLiveHistory(s);
  s.retry = enabled(s.retry);
  s.upperTicket = enabled(s.upperTicket);
  if (!validFreeze(s.czFreeze) || !s.czFreeze) s.czFreeze = "";
  if (
    !(s.ceiling === null || ceilings.includes(s.ceiling)) ||
    !small(s.boost, maxStageGames + 1)
  )
    throw Error("invalid zone");
  if (!validCue(s.cue) || !validStamp(s.stamps) || !validHold(s.hold))
    throw Error("invalid phase data");
  if (!validRematch(s)) throw Error("invalid story rematch");
  if (!validSkills(s.skills)) throw Error("invalid lamps");
  if (!phases.includes(s.phase) || !bonusTypes.includes(s.bonusType))
    throw Error("invalid bonus");
  if (
    !small(s.accel, 3) ||
    !small(s.accelLeft, 6) ||
    !Array.isArray(s.boxes) ||
    s.boxes.length > giftLimit ||
    !s.boxes.every(validGift)
  )
    throw Error("invalid rewards");
  if (typeof s.message !== "string" || s.message === "次の曲はデュエット！")
    s.message = "";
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
    "points",
    "chain",
    "totalIn",
    "totalOut",
    "top",
    "extra",
    "legends",
    "forced",
    "best",
    "earned",
    "resume",
  ] as const)
    if (!uint(s[name])) throw Error(name);
  if (
    !modes.includes(s.mode) ||
    !centers(s.centers) ||
    (debugBuild && !isSetting(s.setting))
  )
    throw Error("invalid cabinet");
  if (typeof s.bet !== "boolean" || (s.bet && (s.replay || s.spin)))
    throw Error("invalid bet");
  s.vibrate = enabled(s.vibrate);
  if (s.spin) {
    if (s.spin.revive && (s.mode !== "extra" || s.left !== 1))
      throw Error("invalid session revival");
    const { role, stopped, nav } = s.spin;
    if (
      !validRoll(s.spin) ||
      !validLegendRoll(s) ||
      typeof role !== "string" ||
      !Object.hasOwn(roles, role) ||
      !centers(s.spin.centers) ||
      !order(stopped) ||
      stopped.length >= 3 ||
      (nav && (!order(nav) || nav.length !== 3))
    )
      throw Error("invalid spin");
  }
  if (!debugBuild) lockCabinet(s);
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
  restoreReels(s);
}

function restorePendingPlay(s: GameState, saved: GameState) {
  if (!isInstrument(s.track)) s.track = "drum";
  validatePark(s);
  restoreBoost(s);
  restoreStory(s);
  restoreBonus(s, saved);
  if (!validJudge(s) || !validAmount(s)) throw Error("invalid live judge");
  const czHotQuestion = saved.czHotQuestion;
  if (
    !s.spin &&
    !s.verdict &&
    s.czFreeze &&
    (s.mode === "cz" || s.mode === "extra") &&
    typeof czHotQuestion === "boolean"
  )
    s.czHotQuestion = czHotQuestion;
}

function restoreDisplay(s: GameState, saved: GameState) {
  restoreScene(s, saved.scene);
  // Older saves used the outgoing DRIVE scene as the result marker.
  s.driveResultPending =
    !saved.spin &&
    s.mode === "bonus" &&
    s.bonusType === "legend" &&
    s.left === s.legend?.total &&
    (saved.driveResultPending === undefined
      ? s.scene?.mode === "legend"
      : enabled(saved.driveResultPending));
  if (s.legend && !s.spin) s.message = s.message.replace(/^延長！　/, "");
  s.resultBet = enabled(s.resultBet) && (s.bet || s.replay) && hasBetResult(s);
  keepReply(s, saved.reply);
}

export function restoreGameState(saved: GameState | undefined) {
  if (!saved || !uint(saved.coins) || !uint(saved.games))
    throw Error("missing state");
  const s = initial();
  // Only restore state fields the game actually understands. User text stays
  // out of markup, including event labels from other devices.
  for (const name of Object.keys(s))
    if (Object.hasOwn(saved, name))
      Reflect.set(s, name, Reflect.get(saved, name));
  restoreSessionOrigin(s);
  s.meters = sanitizeMeters(saved.meters);
  s.finales = finaleCount(saved);
  restoreProgress(s, saved);
  restoreCabinet(s);
  restorePendingPlay(s, saved);
  restoreDisplay(s, saved);
  return s;
}
