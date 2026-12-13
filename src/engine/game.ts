import { debugBuild } from "../build.ts";
import type {
  Role,
  Flag,
  Random,
  Mode,
  Outcome,
  RushDraw,
  GameState,
} from "./types.ts";
import { beforeStop, afterStop } from "./counters.ts";
import { currentLegend, rollLegend } from "./legend.ts";
import {
  nextCeiling,
  direct,
  passage,
  normalDraw,
  commonBell,
} from "./normal.ts";
import { readyForFinale } from "./results.ts";
import { soloFor } from "./attack.ts";
import { baseSkills, rushDraw, pointDraw } from "./rush.ts";
import {
  land,
  strips,
  stopCount,
  completeReels,
  homePositions,
  homeCenters,
} from "./reels.ts";
import { defaultSetting, roles, isBonus, isRole, isFlag } from "./rules.ts";
import { settle } from "./settlement.ts";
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
    boost: 0,
    secret: false,
    common: false,
    mode: "normal",
    left: 0,
    centers: homeCenters(),
    positions: homePositions.slice(),
    lastRole: "",
    replay: false,
    pay: 0,
    spin: null,
    message: "",
    setting: defaultSetting,
    phase: "",
    points: 0,
    skills: baseSkills(),
    doubleNext: false,
    hold: null,
    attack: null,
    chain: 0,
    upper: false,
    high: false,
    passed: false,
    upperTicket: false,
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
  if (s.mode === "rush") {
    const prize = s.hold?.prize;
    return prize === "blue" || prize === "episode" ? prize : "double";
  }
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
export function maxBet(s: GameState) {
  if (s.spin || s.bet || s.replay || s.coins < 3 || s.attack) return false;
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
) {
  if (s.spin || s.attack || (!s.bet && !s.replay && s.coins < 3)) return false;
  if (!debugBuild) s.setting = defaultSetting;
  const force = debugBuild && isFlag(requested) ? requested : "";
  const betCost = s.replay ? 0 : 3;
  if (!s.replay && !s.bet) {
    s.coins -= 3;
    s.totalIn += 3;
  }
  s.retry = false;
  s.bet = false;
  s.replay = false;
  s.pay = 0;
  s.attack = null;
  s.message = "";
  s.lastClip = "";
  s.common = false;
  s.lastRole = "";
  if (s.ceiling === null) s.ceiling = nextCeiling(s.setting, rng());
  if (force) s.forced++;
  let role = force && isRole(force) ? force : draw(s.mode, rng());
  let event: Outcome, rush: RushDraw | null | undefined;
  if (force && !isRole(force)) {
    switch (force) {
      case "countdown":
        event = "double";
        break;
      case "common":
        event = "";
        break;
      case "lock":
        event = "at";
        break;
      case "reverse":
        event = "prelude";
        break;
      default:
        event = force;
    }
    role =
      force === "common" ? "bell" : force === "reverse" ? "chance" : "miss";
  } else if (role === "middleCherry") event = cherryAward(s, rng);
  else if (isBonus(role)) event = role;
  else if (s.mode === "rush") {
    rush = rushDraw(s, role, rng);
    event = rush?.event || "";
  } else if (s.mode === "normal") event = direct(s, rng) ? "at" : "";
  else if (s.mode === "cz" || s.mode === "extra") event = passage(s, role, rng);
  else event = "";
  // 通常のプレミアの一部と上位CZ成功時の一部で専用の7Gへ。
  if (
    !force &&
    ((event === "premium" && rng() < 0.125) ||
      (s.mode === "extra" &&
        s.left === 1 &&
        event === "pass" &&
        rng() < 0.03125))
  )
    event = "legend";
  if (role !== "middleCherry") {
    if (event === "legend") role = "premium";
    else if (isBonus(event)) role = event;
  }
  const nav =
    (s.mode === "bonus" || s.mode === "legend") &&
    role === "bell" &&
    force !== "common"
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
    forced: !!force,
    setting: s.setting,
    role,
    event,
    centers: resultCenters(role, rng),
    stopped: [],
    nav,
    track,
    rush: rush ?? null,
    attack: soloFor(event, force, rng),
    points:
      s.mode === "bonus" &&
      !currentLegend(s) &&
      s.bonusType !== "opening" &&
      !event
        ? pointDraw(s, role, rng)
        : null,
  };
  if (s.mode === "normal" && !event) normalDraw(s, s.spin, rng);
  rollLegend(s, s.spin, rng);
  if (
    !event &&
    s.mode === "bonus" &&
    !currentLegend(s) &&
    s.left <= 15 &&
    readyForFinale(s, 15)
  )
    s.spin.afterFinale = rng() < 1 / 32;
  if (force === "reverse" || role === "middleCherry") s.spin.reverse = true;
  if (force === "lock") s.spin.lock = 3;
  else if (
    (s.mode === "cz" || s.mode === "extra") &&
    s.left === 1 &&
    ["pass", ""].includes(event)
  ) {
    s.spin.lock = event === "pass" ? 3 : rng() < 0.4 ? 2 : 1;
  }
  if (
    force === "common" ||
    (!force &&
      (s.mode === "normal" || s.mode === "cz") &&
      role === "bell" &&
      commonBell(s, rng))
  )
    s.spin.common = true;
  return true;
}
export function stop(s: GameState, i: number, elapsed?: number) {
  const spin = s.spin;
  if (!spin || ![0, 1, 2].includes(i) || spin.stopped.includes(i)) return false;
  land(s, i, elapsed);
  spin.stopped.push(i);
  if (spin.stopped.length !== 3) return true;
  s.lastRole = completeReels(s, spin);
  s.spin = null;
  s.games++;
  const result = beforeStop(s, spin);
  settle(s, spin);
  afterStop(s, result);
  if (s.lastClip) s.movies[s.lastClip] = (s.movies[s.lastClip] || 0) + 1;
  if (s.games % 10 === 0) {
    s.graph.push(s.coins - 500 - s.loan);
    if (s.graph.length > 201) s.graph.shift();
  }
  return true;
}
export function broke(s: GameState) {
  return !s.spin && !s.bet && !s.attack && !s.replay && s.coins < 3;
}
export function borrow(s: GameState) {
  if (broke(s)) {
    s.loan += 500;
    s.coins += 500;
  }
}
