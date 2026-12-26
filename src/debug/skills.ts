import { $, type Action } from "../dom.ts";
import type { GameState } from "../engine/types.ts";
import { skills } from "../skills/catalog.ts";
import { progress } from "../skills/progress.ts";

export function setSkills(s: GameState, all: boolean) {
  if (s.spin || s.judge?.skillSeven) return;
  const p = progress(s);
  p.levels = {};
  p.off = [];
  p.charging = {};
  p.misses = 0;
  delete p.seen;
  delete p.autoStops;
  delete p.autoCompact;
  delete p.autoSkipEffects;
  delete p.high;
  delete p.lastHigh;
  delete p.flag;
  delete p.destination;
  if (all) for (const skill of skills) p.levels[skill.id] = skill.levels.length;
}
export function setupSkillDebug(state: () => GameState, commit: Action) {
  for (const all of [true, false]) {
    const id = all ? "unlockSkills" : "resetSkills";
    $(id).onclick = () => {
      setSkills(state(), all);
      commit();
    };
  }
  return () => {
    const s = state();
    const busy = !!s.spin || !!s.judge?.skillSeven;
    for (const id of ["unlockSkills", "resetSkills"])
      $(id).toggleAttribute("disabled", busy);
    $("skillStatus").textContent = busy
      ? "回転・当選の確定後に操作できます"
      : "取得済み " +
        Object.keys(s.skills?.levels ?? {}).length +
        "／" +
        skills.length;
  };
}
