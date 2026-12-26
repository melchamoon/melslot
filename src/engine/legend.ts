import { driveRate } from "../skills/progress.ts";
import {
  climbGames,
  drawClimb,
  flyOn,
  openClimb,
  validClimb,
} from "./climb.ts";
import { bonusConsumption, lotteryRole } from "./rules.ts";
import { baseStLamps, rushGames } from "./rush.ts";
import { resetGifts } from "./gifts.ts";
import { sum } from "./sky.ts";
import type { Role, Random, Spin, GameState } from "./types.ts";

type ExtraNotes = readonly (readonly [below: number, medals: number])[];
const fruitNotes = [
  [0.625, 30],
  [0.875, 50],
  [Infinity, 100],
] as const;
const extraNotes: Partial<Record<Role, ExtraNotes>> = {
  cherry: fruitNotes,
  melon: fruitNotes,
  strong: [
    [0.5, 100],
    [Infinity, 300],
  ],
  middleCherry: [[Infinity, 500]],
};
export function extraNote(role: Role, r: number) {
  const notes = extraNotes[role];
  return notes?.find(([below]) => r < below)?.[1] ?? notes?.at(-1)?.[1] ?? 0;
}
export function currentLegend(s: GameState) {
  return (
    s.mode === "legend" || (s.mode === "bonus" && s.bonusType === "legend")
  );
}
export function startLegend(s: GameState) {
  if (!s.upper) s.top++;
  s.upper = true;
  s.phase = "main";
  s.resume = rushGames.main;
  s.mode = "legend";
  s.bonusType = "legend";
  s.stLamps = baseStLamps();
  resetGifts(s);
  s.doubleNext = false;
  s.upperTicket = false;
  s.hold = s.rematch = null;
  s.left = climbGames;
  s.points = 0;
  s.chain++;
  s.hits++;
  s.legends++;
  s.legend = { total: 0, gains: 0, value: 0, climb: openClimb() };
}
export function rollLegend(s: GameState, spin: Spin, rng: Random) {
  if (spin.event || !currentLegend(s)) return;
  const climb = s.legend?.climb;
  if (climb)
    climb.turn = drawClimb(
      climb,
      s.left,
      lotteryRole(spin),
      rng,
      s.skills?.levels,
    );
  else {
    // A saved cherry and a fruit on this lever both pay.
    const released =
      s.parody?.route === "mai" &&
      s.parody.turn === 1 &&
      spin.role !== "middleCherry";
    spin.value = spin.stocked
      ? 0
      : extraNote(spin.role, rng()) + (released ? 500 : 0);
    if (s.left + spin.value <= bonusConsumption(spin))
      spin.repeat = rng() < driveRate(s, false);
  }
}
/** During the flight every stop adds its medals at once. */
export function climbStop(s: GameState, spin: Spin) {
  const { legend } = s;
  const turn = legend?.climb?.turn;
  if (legend && turn && !spin.event)
    legend.total += turn.gains[spin.stopped.length - 1];
}
/** The guitar has left. A false end looks exactly like the real one. */
export const flightOver = (s: GameState) =>
  !s.spin && !!s.legend?.climb?.turn?.ends;
/** The lever that starts to pay also clears the flight from the screen. */
export function closeClimb(s: GameState) {
  if (s.mode === "bonus" && s.legend?.climb) delete s.legend.climb;
}
function settleClimb(s: GameState, data: NonNullable<GameState["legend"]>) {
  const { climb } = data;
  if (!climb?.turn) throw new Error("Missing DUAL DRIVE turn");
  const { gains, ends, returns } = climb.turn;
  data.value = sum(gains);
  if (data.value) data.gains++;
  s.left = flyOn(climb, s.left, s.skills?.levels);
  if (!ends) return;
  s.message = "合計 " + data.total + " 枚！";
  if (returns) return;
  s.mode = "bonus";
  s.left = data.total;
}
export function legendGain(s: GameState, spin: Spin) {
  const data = s.legend;
  if (data?.climb) {
    settleClimb(s, data);
    return false;
  }
  if (!data || spin.value == null) throw new Error("Missing DUAL BONUS roll");
  data.value = spin.value;
  data.total += spin.value;
  if (data.value) {
    data.gains++;
    s.message = "＋" + spin.value + "枚！";
  }
  s.left += spin.value - bonusConsumption(spin);
  return s.left <= 0;
}
export function validLegendRoll(s: GameState) {
  if (!s.spin) return false;
  const { value, repeat, event, role } = s.spin;
  const climb = s.legend?.climb;
  if (!currentLegend(s) || event || climb)
    return (
      value == null &&
      repeat == null &&
      // The announcement and the LIVE JUDGE come ahead of the first turn. An
      // event that breaks into the flight has no turn of its own.
      (!climb || !!event || !!climb.turn !== (s.judge?.drive === true))
    );
  if (value === undefined) return false;
  const notes = extraNotes[role];
  const released =
    s.parody?.route === "mai" && s.parody.turn === 1 && role !== "middleCherry";
  const own = value - (released ? 500 : 0);
  const validValue = s.spin.stocked
    ? value === 0
    : notes
      ? notes.some(([, medals]) => medals === own)
      : own === 0;
  const ending = s.left + value <= bonusConsumption(s.spin);
  return validValue && (ending ? typeof repeat === "boolean" : repeat == null);
}

/** A flight saved by the version with seven games goes on as a new one. */
export function upgradeLegend(s: GameState) {
  const { legend, spin, judge } = s;
  if (s.mode !== "legend" || !legend || legend.climb) return;
  const climb = openClimb();
  legend.climb = climb;
  s.left = judge ? climbGames : Math.min(climbGames, s.left + 3);
  if (!spin || judge) return;
  const { value = 0 } = spin;
  delete spin.value;
  climb.turn = {
    gains: [0, 0, value],
    heat: 0,
    rise: true,
    ends: false,
    returns: false,
    stock: 0,
  };
}
export function validLegend(s: GameState) {
  if (!currentLegend(s)) return !s.legend;
  const l = s.legend;
  if (
    !l ||
    !s.upper ||
    s.bonusType !== "legend" ||
    ![l.total, l.gains, l.value].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    ) ||
    l.total < l.value
  )
    return false;
  if (s.mode === "legend")
    return (
      !!l.climb && validClimb(l.climb) && s.left >= 0 && s.left <= climbGames
    );
  // The total stays on the screen until the lever that starts to pay it.
  if (l.climb && (!validClimb(l.climb) || !flightOver(s) || s.left !== l.total))
    return false;
  return s.left > 0 && s.left <= l.total;
}
