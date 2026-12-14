import { validAmount } from "./engine/bonus-amount.ts";
import { restoreDouble } from "./engine/legacy-double.ts";
import { validJudge } from "./engine/live-judge.ts";
import { validStoryRight } from "./engine/judge-right.ts";
import { debugBuild } from "./build.ts";
import { debugPreferences } from "./debug/preferences.ts";
import { lockCabinet } from "./release.ts";
import type {
  Hold,
  Skill,
  Gift,
  Points,
  Spin,
  Snapshot,
  Levels,
} from "./engine/types.ts";
import { validatePark } from "./engine/park.ts";
import { restoreBoost, validBoostPhase } from "./engine/boost.ts";
import { restoreScene } from "./scene-view.ts";
import { keepReply } from "./play-lines.ts";
import { validStory } from "./engine/hold-story.ts";
import { restoreStory } from "./engine/rush.ts";
import { validCue } from "./engine/practice.ts";
import { sanitizeMeters } from "./engine/counters.ts";
import { validLegendRoll, validLegend } from "./engine/legend.ts";
import { isAtTrack } from "./tracks.ts";
import { timingRange } from "./timing.ts";
import { validScores } from "./chart.ts";
import { validLive, validSummary } from "./engine/results.ts";
import { validAttack } from "./engine/attack.ts";
import { library } from "./collection.ts";
import { initial, roles, symbols } from "./engine/game.ts";
import { restoreBonus } from "./engine/bonus-result.ts";
import { restoreVerdict } from "./engine/verdict.ts";
import { restoreReels } from "./engine/reels.ts";
import { isRole } from "./engine/rules.ts";
import { liveCaption, restoreEarnedV } from "./engine/settlement.ts";
export const key = "melslot.v1";
// Only literal booleans may enable options in imported JSON.
const enabled = (v: unknown) => v === true;
const unmuted = (v: unknown) => v !== false;
const fallback = key + ".backup";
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
  return (
    !hold ||
    (validStory(hold) &&
      [-1, 0, 1, 2, 3].includes(hold.part) &&
      ["", "bonus", "double", "blue", "episode"].includes(hold.prize))
  );
}
function validSkill(skill: Skill) {
  return (
    record(skill) &&
    (skill.kind === "double" ||
      (skill.kind === "lamp" &&
        small(skill.part, 4) &&
        [1, 2].includes(skill.level)))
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
  // Older spins held only the numeric IDs of guaranteed skills. Upgrade
  // those without rerolling their rewards, even on a partially stopped save.
  points.gifts = points.gifts.map((gift: Gift | number): Gift => {
    if (typeof gift !== "number") return gift;
    return {
      tone: "red",
      reward:
        gift === 4
          ? { kind: "double" }
          : { kind: "lamp", part: gift, level: 1 },
    };
  });
  return (
    [0, 5, 10, 20, 30, 50, 100, 150, 200, 300].includes(points.gain) &&
    (points.accelerate === undefined ||
      typeof points.accelerate === "boolean") &&
    points.gifts.every(validGift)
  );
}
function validStamp(n: unknown) {
  return n == null || small(n, 12);
}
function validSession(roll: Spin) {
  const cut = roll.session;
  if (cut === undefined) return true;
  if (!record(cut) || !["none", "now", "revive"].includes(cut.reveal))
    return false;
  if (cut.reveal !== "none" && !["pass", "at", "legend"].includes(roll.event))
    return false;
  if (roll.lock === 3 && cut.reveal === "none") return false;
  const colors = ["white", "blue", "green", "red"];
  return roll.lock
    ? (cut.actor === "M" || cut.actor === "N") &&
        typeof cut.echo === "boolean" &&
        colors.includes(cut.first ?? "") &&
        (roll.lock > 1
          ? colors.includes(cut.second ?? "")
          : cut.second === undefined)
    : cut.actor === undefined &&
        cut.first === undefined &&
        cut.second === undefined;
}
function validRoll(roll: Spin) {
  const { points, rush } = roll;
  return (
    (roll.setting === undefined ||
      (typeof roll.forced === "boolean" &&
        [0, 3].includes(roll.betCost) &&
        uint(roll.setting) &&
        roll.setting >= 1 &&
        roll.setting <= 6)) &&
    (roll.afterFinale == null || typeof roll.afterFinale === "boolean") &&
    (roll.lock == null || [1, 2, 3].includes(roll.lock)) &&
    validSession(roll) &&
    (roll.boostView === undefined || validBoostPhase(roll.boostView)) &&
    (roll.boost == null ||
      ((roll.forced && roll.event === "boost"
        ? uint(roll.boost) && roll.boost > 0 && roll.boost <= 32
        : [16, 20, 24, 28, 32, 25, 30, 35].includes(roll.boost)) &&
        typeof roll.secret === "boolean")) &&
    (roll.ticketDrive === undefined || typeof roll.ticketDrive === "boolean") &&
    (roll.upperDrawn === undefined || typeof roll.upperDrawn === "boolean") &&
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
          (rush.final === true &&
            !rush.event &&
            !rush.hold &&
            validStoryRight(rush.right))) &&
        (rush.up == null || typeof rush.up === "boolean") &&
        (rush.final == null || typeof rush.final === "boolean") &&
        (rush.event === undefined ||
          ["", "bonus", "double", "episode", "blue"].includes(rush.event)))) &&
    (roll.event == null ||
      [
        "",
        "pass",
        "at",
        "extra",
        "high",
        "cz",
        "top",
        "hold",
        "judge",
        "prelude",
        "legend",
        "finale",
        "stamp",
        "boost",
        "premium",
        "bonus",
        "double",
        "episode",
        "blue",
      ].includes(roll.event)) &&
    (roll.track == null || ["drum", "guitar"].includes(roll.track))
  );
}
function decode(raw: string | null) {
  if (!raw) throw Error("missing save");
  return normalize(JSON.parse(raw));
}
// Migrate only the two saved captions, keeping mode identifiers and numbers intact.
function savedLabel(text: string) {
  return text
    .replace(/前兆[ 　]*((?:ドラム|ギター)?練習)/g, "$1")
    .replaceAll("前兆", "練習")
    .replace(/変換高確中?|高確中/g, "楽屋")
    .replace(/(夜の公園|楽屋|練習)[ 　]*ステージ/g, "$1")
    .replaceAll("変換予告", "セッション柄揃い当選")
    .replace(/変換フラワー|^(?:花|フラワー)$/g, "セッション柄")
    .replace(/(?:花|フラワー)(?=揃い|が(?:3つ)?揃)/g, "セッション柄")
    .replace(/(^|[^a-z])HOLD(?![a-z])/gi, "$1ストーリー")
    .replace(/(加速)[ 　]*[0-9０-９]+[ 　]*[gｇ]/gi, "$1")
    .replace(/[8８][ 　]*[gｇ][ 　]*通過/gi, "次はギター！")
    .replace(/[＋+][ 　]*[1１][ 　]*[gｇ]/gi, "延長！")
    .replace(/(セッション)[ 　]+[cｃ][zｚ]/gi, "$1")
    .replace(
      /(?:(上位|高期待度|超|通常)[ 　]*)?[cｃ][zｚ](?:[ 　]*((?:和楽器|超)?セッション))?/gi,
      (_, type?: string, name?: string) => {
        if (name) return name;
        if (type === "上位") return "和楽器セッション";
        return type === "高期待度" || type === "超"
          ? "超セッション"
          : "セッション";
      },
    );
}
// Keep ATTACK, GREAT and other words intact. Older stage names prefixed
// the instrument and encore with the machine's internal abbreviation.
function savedMessage(text: string) {
  if (/^(次のフレーズへ|リハーサルへ|演奏スタート！)$/.test(text)) return "";
  const label = savedLabel(text)
    .replace(
      /(^|[^a-zａ-ｚ])[aａ][tｔ][ 　]*(?=(?:ドラム|ギター)RUSH|アンコール)/gi,
      "$1",
    )
    .replace(/(^|[^a-zａ-ｚ])[aａ][tｔ](?![a-zａ-ｚ])/gi, "$1RUSH");
  return label === "次はギター！" ? "練習続行！" : liveCaption(label);
}
function normalize(saved: Snapshot): Snapshot {
  if (!saved?.s || !uint(saved.s.coins) || !uint(saved.s.games))
    throw Error("missing state");
  const s = initial();
  // Only restore state fields the game actually understands. User text stays
  // out of markup, including event labels from other devices.
  for (const name of Object.keys(s))
    if (Object.hasOwn(saved.s, name))
      Reflect.set(s, name, Reflect.get(saved.s, name));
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
  s.meters = sanitizeMeters(saved.s.meters);
  s.movies = library(saved.s);
  s.scores = validScores(saved.s.scores);
  s.timing = timingRange(saved.s.timing);
  s.mirror = enabled(s.mirror);
  if (![0.75, 1, 1.25, 1.5, 2].includes(s.scrollRate)) s.scrollRate = 1;
  if (!validLegend(s)) throw Error("invalid legend");
  if (!validLive(s)) s.live = null;
  if (
    !Array.isArray(s.lives) ||
    s.lives.length > 10 ||
    !s.lives.every(validSummary)
  )
    s.lives = [];
  s.retry = enabled(s.retry);
  s.upperTicket = enabled(s.upperTicket);
  if (!["", "M", "N"].includes(s.czActor)) throw Error("invalid session actor");
  if (s.czAnnounced && !s.passed) throw Error("invalid session award");
  if (
    ![250, 400, 600, 750, 850, null].includes(s.ceiling) ||
    !small(s.boost, 36)
  )
    throw Error("invalid zone");
  s.boost = Math.min(32, s.boost);
  if (small(saved.s.read, 9)) s.read = saved.s.read;
  if (!validCue(s.cue) || !validStamp(s.stamps) || !validHold(s.hold))
    throw Error("invalid phase data");
  if (
    !Array.isArray(s.skills) ||
    s.skills.length !== 4 ||
    !s.skills.every((n) => small(n, 3))
  )
    throw Error("invalid lamps");
  if (
    !["", "intro", "main", "st"].includes(s.phase) ||
    ![
      "",
      "opening",
      "premium",
      "bonus",
      "double",
      "episode",
      "blue",
      "legend",
    ].includes(s.bonusType)
  )
    throw Error("invalid bonus");
  if (
    !Object.hasOwn(saved.s, "accel") &&
    s.mode === "bonus" &&
    s.bonusType === "bonus"
  )
    s.accel = 1;
  if (
    !small(s.accel, 3) ||
    !small(s.accelLeft, 6) ||
    !Array.isArray(s.boxes) ||
    s.boxes.length > 10 ||
    !s.boxes.every(validGift)
  )
    throw Error("invalid rewards");
  s.message = typeof s.message === "string" ? savedMessage(s.message) : "";
  if (typeof s.lastClip !== "string") s.lastClip = "";
  if (
    !s.judge &&
    (s.verdict?.kind === "judge" ||
      s.bonusNotice?.kind === "judge" ||
      s.spin?.verdict?.kind === "judge")
  )
    throw Error("missing live judge");
  restoreVerdict(s, saved.s);
  for (const name of [
    "returning",
    "common",
    "secret",
    "replay",
    "high",
    "passed",
    "czAnnounced",
    "upper",
    "doubleNext",
    "rhythm",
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
    !["normal", "cz", "rush", "bonus", "extra", "legend"].includes(s.mode) ||
    !centers(s.centers) ||
    (debugBuild && (!uint(s.setting) || s.setting < 1 || s.setting > 6))
  )
    throw Error("invalid cabinet");
  if (typeof s.bet !== "boolean" || (s.bet && (s.replay || s.spin)))
    throw Error("invalid bet");
  for (const option of ["manualBet", "vibrate"] as const)
    s[option] = enabled(s[option]);
  if (!["all", "major", "off"].includes(s.moviesMode)) s.moviesMode = "all";
  if (s.subtitles !== "off") s.subtitles = "on";
  if (s.signal !== "early" && s.signal !== "win") s.signal = "normal";
  if (!isAtTrack(s.setlist)) s.setlist = "auto";
  restoreDouble(s);
  if (
    s.attack &&
    (!validAttack(s.attack) ||
      (s.mode !== "bonus" && s.spin?.sessionOrigin?.mode !== "bonus") ||
      (s.spin && (!s.spin.verdict?.won || s.spin.stopped?.length)))
  )
    throw Error("invalid attack");
  if (s.spin) {
    // Pre-award saves carried a transient tease unrelated to actual prizes.
    Reflect.deleteProperty(s.spin, "reverse");
    if (s.spin.attack && !validAttack(s.spin.attack))
      throw Error("invalid solo");
    if (
      s.spin.session?.reveal === "revive" &&
      (s.mode !== "extra" || s.left !== 1)
    )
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
  // Upgrade saves from the original single-phase RUSH.
  if (s.mode === "rush" && !s.phase) s.phase = s.left <= 20 ? "intro" : "main";
  if (s.mode === "bonus" && !s.phase) {
    s.phase = "main";
    s.resume = 50;
    s.bonusType = "bonus";
  }
  if (
    !Array.isArray(s.graph) ||
    !s.graph.length ||
    s.graph.length > 201 ||
    !s.graph.every(Number.isSafeInteger)
  )
    s.graph = [s.coins - 500 - s.loan];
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
  else s.history = s.history.map((h) => ({ ...h, label: savedLabel(h.label) }));
  if (
    s.message === "共通ベル" ||
    Object.values(roles).some((r) => r[0] === s.message)
  )
    s.message = "";
  if (!isRole(s.lastRole)) s.lastRole = "";
  restoreReels(s, !Object.hasOwn(saved.s, "lastRole"));
  if (!["drum", "guitar"].includes(s.track)) s.track = "drum";
  if (!record(s.records)) s.records = {};
  for (const instrument of ["drum", "guitar"] as const) {
    if (
      !(["combo", "best", "great", "perfect", "good"] as const).every((k) =>
        uint(s.records[instrument]?.[k]),
      )
    )
      delete s.records[instrument];
  }
  s.legacyUpgrade =
    enabled(s.legacyUpgrade) &&
    !s.spin &&
    s.mode === "rush" &&
    s.upper &&
    s.left === 50;
  validatePark(s);
  restoreBoost(s, saved.s);
  restoreStory(s);
  restoreEarnedV(s);
  restoreBonus(s, saved.s);
  if (!validJudge(s) || !validAmount(s)) throw Error("invalid live judge");
  restoreScene(s, saved.s.scene);
  keepReply(s, saved.s.reply);
  const levels: Partial<Levels> = {};
  for (const k of ["fx", "music"] as const) {
    const v = saved.levels?.[k];
    if (uint(v) && v <= 100) levels[k] = v;
  }
  return {
    s,
    levels,
    sound: unmuted(saved.sound),
    ...(debugBuild ? { debug: debugPreferences(saved) } : {}),
  };
}
export function restore(
  store: Pick<Storage, "getItem">,
  raw = store.getItem(key),
) {
  if (!raw && !store.getItem(fallback)) return null;
  try {
    return decode(raw);
  } catch {
    const recovered = decode(store.getItem(fallback));
    return { ...recovered, recovered: true };
  }
}
export function persist(store: Pick<Storage, "setItem">, data: Snapshot) {
  const raw = JSON.stringify(data);
  // Store the current spin independently so a bad primary entry can't reroll it.
  store.setItem(key, raw);
  try {
    store.setItem(fallback, raw);
  } catch {
    /* The primary write succeeded. */
  }
  return raw;
}

export function writeTransfer(snapshot: Snapshot) {
  return JSON.stringify({ format: "melslot", version: 1, data: snapshot });
}
export function readTransfer(text: string) {
  const file = JSON.parse(text);
  if (file?.format !== "melslot" || file.version !== 1 || !record(file.data?.s))
    throw Error("invalid file");
  return normalize(file.data);
}
