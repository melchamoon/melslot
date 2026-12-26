import type { AutoStop } from "./auto-stops.ts";
import type { GameState, Setting, Spin } from "../engine/types.ts";
import { revealedDrives } from "../engine/bonus-names.ts";
import { loanMedals, wager } from "../engine/medals.ts";
import {
  byId,
  skills,
  isSkillId,
  type Skill,
  type SkillId,
} from "./catalog.ts";

type Levels = Partial<Record<SkillId, number>>;
export interface SkillProgress {
  introduced?: true;
  seen?: Levels;
  autoStops?: AutoStop[];
  autoCompact?: true;
  autoSkipEffects?: true;
  levels: Levels;
  off: SkillId[];
  spent: number;
  borrowed: number;
  seatFrom: number;
  charging: Levels;
  flag?: SkillId;
  destination?: import("../daily-stage.ts").DailyPlace;
  high?: number;
  lastHigh?: number;
  misses: number;
}

export const unlockGames = byId.waitCut.levels[0].n;
export function progress(s: GameState): SkillProgress {
  return (s.skills ??= {
    levels: {},
    off: [],
    spent: 0,
    borrowed: borrowed(s),
    seatFrom: 0,
    charging: {},
    misses: 0,
  });
}

export function levelOf(s: GameState, id: SkillId) {
  return s.skills?.levels[id] ?? 0;
}
export function active(s: GameState, id: SkillId) {
  return s.skills?.off.includes(id) ? 0 : levelOf(s, id);
}
export function skillWait(s: GameState) {
  return [4100, 3500, 3000, 2500, 2000, 0][active(s, "waitCut")];
}
export function aims(s: GameState, spin: Spin) {
  if (spin.answer && !spin.nav) return false;
  return !!active(s, "aimMaster") || (!!spin.nav && !!active(s, "autoAim"));
}
export const unlocked = (s: GameState) =>
  s.games >= unlockGames || !!levelOf(s, "waitCut");
// Older saves only have the lifetime loan total. A loan is offered below
// one wager, so at most the last loan plus that remainder can be unspent.
export function borrowed(s: GameState) {
  return (
    s.skills?.borrowed ?? Math.min(s.coins, s.loan, loanMedals + wager - 1)
  );
}
export const usable = (s: GameState) => Math.max(0, s.coins - borrowed(s));
export function count(
  s: GameState,
  key: "games" | "hits" | "blue" | "dual" | "extra" | "top" | "finale",
) {
  switch (key) {
    case "dual":
      return revealedDrives(s);
    case "finale":
      return s.scene?.readout?.finales ?? s.finales;
    case "blue":
      return Object.values(s.meters).reduce((n, m) => n + m.blue, 0);
    case "games":
      return s.games;
    default:
      // The third stop has settled, but the next lever announces the win.
      return s.scene?.readout?.[key] ?? s[key];
  }
}
export const nextLevel = (s: GameState, skill: Skill) =>
  skill.levels[Math.min(levelOf(s, skill.id), skill.levels.length - 1)];
export function missing(s: GameState, skill: Skill) {
  return Object.keys(skill.needs)
    .filter(isSkillId)
    .find((id) => levelOf(s, id) < skill.needs[id]!);
}
export function status(s: GameState, skill: Skill) {
  if (
    levelOf(s, skill.id) === skill.levels.length ||
    (skill.duration && s.skills?.high)
  )
    return "own";
  if (!unlocked(s)) return "locked";
  if (missing(s, skill)) return "pre";
  const next = nextLevel(s, skill);
  if (skill.cond && count(s, skill.cond.count) < next.n) return "cond";
  return usable(s) < next.cost ? "poor" : "can";
}
// Remember the level, not just the skill or the number of available tickets.
// Spending and earning the same medals shouldn't announce a level twice.
function unseen(s: GameState, skill: Skill) {
  return (
    (s.skills?.seen?.[skill.id] ?? 0) <= levelOf(s, skill.id) &&
    status(s, skill) === "can"
  );
}
export function hasNewSkills(s: GameState) {
  return unlocked(s) && skills.some((skill) => unseen(s, skill));
}
export function markSkillsSeen(s: GameState) {
  let changed = false;
  for (const skill of skills) {
    if (!unseen(s, skill)) continue;
    const seen = (progress(s).seen ??= {});
    seen[skill.id] = levelOf(s, skill.id) + 1;
    changed = true;
  }
  return changed;
}
export function current(s: GameState, id: SkillId) {
  return byId[id].levels[levelOf(s, id) - 1];
}
export const chargeCut = (s: GameState) => current(s, "chargeCut")?.cut ?? 0;
export const chargeSpan = (s: GameState, skill: Skill) =>
  Math.round(((skill.charge ?? 0) * (100 - chargeCut(s))) / 100);
export function buy(s: GameState, id: SkillId) {
  const skill = byId[id];
  if (status(s, skill) !== "can") return false;
  const p = progress(s);
  const before = chargeCut(s);
  const cost = nextLevel(s, skill).cost;
  s.coins -= cost;
  p.spent += cost;
  p.levels[id] = levelOf(s, id) + 1;
  p.off = p.off.filter((v) => v !== id);
  const after = chargeCut(s);
  if (after === 100) p.charging = {};
  else if (after !== before)
    for (const flag of Object.keys(p.charging).filter(isSkillId))
      p.charging[flag] = Math.max(
        1,
        Math.min(
          chargeSpan(s, byId[flag]),
          Math.round((p.charging[flag]! * (100 - after)) / (100 - before)),
        ),
      );
  return true;
}
export function toggle(s: GameState, id: SkillId) {
  if (!byId[id].toggle || !levelOf(s, id)) return;
  const p = progress(s);
  if (p.off.includes(id)) p.off = p.off.filter((v) => v !== id);
  else p.off.push(id);
}
export const moveSpan = (s: GameState) =>
  current(s, "moveSeat")?.moveAfter ?? 0;
export const waitLeft = (s: GameState, skill: Skill) =>
  skill.id === "moveSeat"
    ? Math.max(0, moveSpan(s) - s.games + (s.skills?.seatFrom ?? 0))
    : (s.skills?.charging[skill.id] ?? 0);
export function phase(s: GameState, skill: Skill) {
  if (!levelOf(s, skill.id) || (!skill.charge && skill.id !== "moveSeat"))
    return "";
  if (skill.duration && s.skills?.high) return "active";
  if (s.skills?.flag === skill.id) return "set";
  return waitLeft(s, skill) > 0 ? "charge" : "ready";
}
export function settingChoices(s: GameState) {
  return skills
    .flatMap((skill) =>
      skill.settings && levelOf(s, skill.id) ? skill.settings : [],
    )
    .sort((a, b) => a - b);
}
export function seenSetting(s: GameState) {
  const lv = levelOf(s, "readSetting");
  if (!lv) return "";
  return s.setting <= lv || lv >= 5 || s.setting === 7
    ? "設定" + s.setting
    : `設定${lv + 1}〜6`;
}
export function randomSeat(): Setting {
  return ([1, 2, 3, 4, 5, 6] as const)[Math.floor(Math.random() * 6)];
}
export function canChangeSeat(s: GameState) {
  return !s.spin && !s.bet && !s.judge && !s.shrine && !s.skills?.flag;
}
export function canStrike(s: GameState) {
  return (
    s.mode === "normal" &&
    !s.pledge &&
    !s.parody &&
    !s.shrine &&
    !s.verdict?.won
  );
}
export function useFlag(s: GameState, id: SkillId) {
  const skill = byId[id];
  if (
    !skill.charge ||
    phase(s, skill) !== "ready" ||
    s.skills?.flag ||
    s.spin ||
    (skill.win && !canStrike(s))
  )
    return false;
  const p = progress(s);
  if (!skill.duration) p.flag = id;
  else {
    p.high = skill.duration;
    delete p.lastHigh;
    const span = chargeSpan(s, skill);
    if (span) p.charging[id] = span;
  }
  return true;
}
export const flagRoles = {
  flagBell: "common",
  flagReplay: "replay",
  flagWeak: "chance",
  flagCherry: "cherry",
  flagMelon: "melon",
  flagStrong: "strong",
  flagMiddle: "middleCherry",
  flagRed7: "judge",
  flagBlue7: "judge",
  flagDual: "legend",
} as const;
export type ReservedFlag = keyof typeof flagRoles;
export function isFlagSkill(id?: SkillId): id is ReservedFlag {
  return !!id && Object.hasOwn(flagRoles, id);
}
// Only one real wager consumes a reservation. A JUDGE lever or a reload never advances the counters.
export function settleSkills(s: GameState, spin: Spin) {
  const p = s.skills;
  if (!p) return;
  for (const id of Object.keys(p.charging).filter(isSkillId)) {
    if (--p.charging[id]! <= 0) delete p.charging[id];
  }
  if (p.high) {
    const hit = spin.role === "middleCherry";
    p.high--;
    if (hit || !p.high) {
      p.lastHigh = hit ? byId.middleChance.duration! - p.high : 0;
      delete p.high;
    }
  }
  if (spin.skillFlag) {
    const span = chargeSpan(s, byId[spin.skillFlag]);
    if (span) p.charging[spin.skillFlag] = span;
    delete p.flag;
  }
  if (s.mode !== "normal" || s.stamps !== null) p.misses = 0;
}

export function driveRate(s: GameState, middle: boolean) {
  return (middle ? [0.125, 0.18, 0.25, 0.35] : [1 / 32, 0.05, 0.07, 0.1])[
    levelOf(s, "dualDriveUp")
  ];
}
