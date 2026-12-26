import type { GameState, Setting } from "./types.ts";
import { initial } from "./game.ts";
import { byId } from "../skills/catalog.ts";
import {
  canChangeSeat,
  phase,
  progress,
  randomSeat,
  settingChoices,
} from "../skills/progress.ts";

export function changeSeat(s: GameState, pick?: Setting) {
  if (!canChangeSeat(s)) return undefined;
  if (
    pick === undefined
      ? phase(s, byId.moveSeat) !== "ready"
      : pick === s.setting || !settingChoices(s).includes(pick)
  )
    return undefined;
  const next = resetSeat(s);
  const p = progress(next);
  p.seatFrom = s.games;
  p.misses = 0;
  next.setting = pick ?? randomSeat();
  if (s.liveEnded) next.liveEnded = true;
  return next;
}

export function resetSeat(s: GameState): GameState {
  const {
    coins,
    loan,
    games,
    at,
    hits,
    cz,
    best,
    lives,
    totalIn,
    totalOut,
    forced,
    extra,
    top,
    legends,
    history,
    graph,
    finales,
    meters,
    setting,
    vibrate,
    skipParody,
  } = s;
  // A reset abandons the pending seven selection. Keep historical wins
  // but exclude unclassified entries from the per-setting breakdown.
  const settled = structuredClone(meters);
  const skills = s.skills && structuredClone(s.skills);
  if (skills) {
    delete skills.flag;
    delete skills.destination;
  }
  for (const meter of Object.values(settled)) {
    meter.hits -= meter.judging;
    meter.judging = 0;
  }
  return {
    ...initial(),
    ...(skills && { skills }),
    coins,
    loan,
    games,
    at,
    hits,
    cz,
    best,
    lives,
    totalIn,
    totalOut,
    forced,
    extra,
    top,
    legends,
    history,
    graph,
    finales,
    meters: settled,
    setting,
    vibrate,
    skipParody,
  };
}
