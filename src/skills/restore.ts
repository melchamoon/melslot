import { isDailyPlace } from "../daily-stage.ts";
import { isAutoStop, stopOptions } from "./auto-stops.ts";
import { debugBuild } from "../build.ts";
import type { GameState } from "../engine/types.ts";
import { byId, isSkillId, skills } from "./catalog.ts";
import {
  chargeSpan,
  isFlagSkill,
  levelOf,
  missing,
  unlockGames,
} from "./progress.ts";

function check(valid: unknown): asserts valid {
  if (!valid) throw Error("invalid skill progress");
}
function count(n: number, max = Number.MAX_SAFE_INTEGER) {
  return Number.isSafeInteger(n) && n >= 0 && n <= max;
}
function record(value: unknown) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
export function restoreSkills(s: GameState, saved: GameState) {
  const p = saved.skills;
  if (p === undefined) {
    check(s.spin?.skillFlag === undefined);
    return;
  }
  check(
    record(p) && record(p.levels) && record(p.charging) && Array.isArray(p.off),
  );
  check(
    (p.introduced === undefined || Object.is(p.introduced, true)) &&
      count(p.spent) &&
      count(p.seatFrom, s.games) &&
      count(p.borrowed, Math.min(s.loan, s.coins)) &&
      count(p.misses, 4),
  );
  // The first preview granted autoAim before waitCut. Keep those purchases
  // and include the free prerequisite, without altering the medal balance.
  if (p.levels.autoAim && p.levels.waitCut === undefined) p.levels.waitCut = 1;
  // Previously autoPlay could be bought without the free waitCut levels.
  const required = byId.autoPlay.needs.waitCut!;
  if (
    p.levels.autoPlay &&
    (p.levels.waitCut === undefined ||
      (count(p.levels.waitCut, required - 1) && p.levels.waitCut > 0))
  )
    p.levels.waitCut = required;
  if (p.autoSkipEffects !== undefined)
    check(Object.is(p.autoSkipEffects, true));
  s.skills = p;
  let spent = 0;
  for (const [id, lv] of Object.entries(p.levels)) {
    check(isSkillId(id) && lv > 0 && count(lv, byId[id].levels.length));
    check(!missing(s, byId[id]));
    for (const l of byId[id].levels.slice(0, lv)) spent += l.cost;
  }
  if (p.destination !== undefined)
    check(levelOf(s, "stageMove") && isDailyPlace(p.destination));
  if (p.autoCompact !== undefined) check(Object.is(p.autoCompact, true));
  if (p.autoStops !== undefined) {
    // Drop only the retired finale option and retain the other selections.
    const savedStops: unknown = p.autoStops;
    check(
      Array.isArray(savedStops) &&
        savedStops.length <= Object.keys(stopOptions).length + 1 &&
        savedStops.every((id) => id === "finale" || isAutoStop(id)) &&
        new Set(savedStops).size === savedStops.length,
    );
    const stops = savedStops.filter(isAutoStop);
    if (stops.length) p.autoStops = stops;
    else delete p.autoStops;
  }
  if (p.seen !== undefined) {
    check(record(p.seen));
    for (const [id, lv] of Object.entries(p.seen))
      check(isSkillId(id) && lv > 0 && count(lv, byId[id].levels.length));
  }
  if (!debugBuild) {
    check(spent === p.spent);
    check(
      s.games >= unlockGames || !skills.some((skill) => levelOf(s, skill.id)),
    );
  }
  for (const id of p.off)
    check(
      typeof id === "string" &&
        isSkillId(id) &&
        byId[id].toggle &&
        levelOf(s, id),
    );
  for (const [id, left] of Object.entries(p.charging)) {
    check(
      isSkillId(id) &&
        levelOf(s, id) &&
        byId[id].charge &&
        left > 0 &&
        count(left, chargeSpan(s, byId[id])),
    );
  }
  if (p.high !== undefined)
    check(
      levelOf(s, "middleChance") &&
        p.high > 0 &&
        count(p.high, byId.middleChance.duration),
    );
  if (p.lastHigh !== undefined)
    check(
      levelOf(s, "middleChance") &&
        count(p.lastHigh, byId.middleChance.duration),
    );
  if (p.flag !== undefined)
    check(
      typeof p.flag === "string" &&
        isFlagSkill(p.flag) &&
        levelOf(s, p.flag) &&
        !p.charging[p.flag],
    );
  if (s.spin?.skillFlag !== undefined) check(s.spin.skillFlag === p.flag);
}
