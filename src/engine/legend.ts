import { bonusConsumption } from "./rules.ts";
import { baseSkills, rushGames } from "./rush.ts";
import { resetGifts } from "./gifts.ts";
import type { Role, Random, Spin, GameState } from "./types.ts";
export const driveGames = 7;
// Seven games with higher floors and caps for stronger roles.
const floor: Partial<Record<Role, number>> = {
  replay: 100,
  chance: 200,
  melon: 300,
  cherry: 300,
  strong: 300,
  middleCherry: 500,
};
const ceiling: Partial<Record<Role, number>> = {
  replay: 200,
  chance: 300,
  melon: 500,
  cherry: 500,
  strong: 1000,
  middleCherry: 1000,
};
export function legendNote(role: Role, r: number) {
  const base =
    r < 0.05
      ? 50
      : r < 0.24
        ? 100
        : r < 0.8
          ? 150
          : r < 0.888
            ? 200
            : r < 0.966
              ? 300
              : r < 0.996
                ? 500
                : 1000;
  return Math.min(ceiling[role] ?? 150, Math.max(floor[role] ?? 50, base));
}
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
  s.skills = baseSkills();
  resetGifts(s);
  s.doubleNext = false;
  s.upperTicket = false;
  s.hold = s.rematch = null;
  s.left = driveGames;
  s.points = 0;
  s.chain++;
  s.hits++;
  s.legends++;
  s.legend = { total: 0, gains: 0, value: 0 };
}
export function rollLegend(s: GameState, spin: Spin, rng: Random) {
  if (spin.event || !currentLegend(s)) return;
  if (s.mode === "legend") spin.value = legendNote(spin.role, rng());
  else {
    spin.value = extraNote(spin.role, rng());
    if (s.left + spin.value <= bonusConsumption(spin))
      spin.repeat = rng() < 0.03125;
  }
}
export function legendGain(s: GameState, spin: Spin) {
  const data = s.legend;
  if (!data || spin.value == null) throw new Error("Missing DUAL DRIVE roll");
  const note = s.mode === "legend";
  data.value = spin.value;
  data.total += spin.value;
  if (data.value) {
    data.gains++;
    s.message = "＋" + spin.value + "枚！";
  }
  if (note) {
    s.left--;
    if (s.left === 0) {
      s.mode = "bonus";
      s.left = data.total;
      s.driveResultPending = true;
      s.message = "合計 " + s.left.toLocaleString("ja-JP") + " 枚！";
    }
    return false;
  }
  s.left += spin.value - bonusConsumption(spin);
  return s.left <= 0;
}
export function validLegendRoll(s: GameState) {
  if (!s.spin) return false;
  const { value, repeat, event, role } = s.spin;
  if (!currentLegend(s) || event) return value == null && repeat == null;
  const announcing = s.judge?.drive === true;
  if (announcing || value === undefined)
    return announcing && value === undefined && repeat == null;
  if (s.mode === "legend")
    return (
      repeat == null &&
      [50, 100, 150, 200, 300, 500, 1000].includes(value) &&
      value >= (floor[role] ?? 50) &&
      value <= (ceiling[role] ?? 150)
    );
  const notes = extraNotes[role];
  const validValue = notes
    ? notes.some(([, medals]) => medals === value)
    : value === 0;
  const ending = s.left + value <= bonusConsumption(s.spin);
  // Older saves may have drawn the repeat on a small remaining balance
  // even when the current role no longer finishes the bonus.
  return (
    validValue &&
    (ending
      ? typeof repeat === "boolean"
      : repeat == null || (s.left + value <= 15 && typeof repeat === "boolean"))
  );
}
export function validLegend(s: GameState) {
  if (!currentLegend(s)) return !s.legend;
  const l = s.legend;
  return (
    !!l &&
    s.upper &&
    s.bonusType === "legend" &&
    s.left > 0 &&
    [l.total, l.gains, l.value].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    ) &&
    l.total >= l.value &&
    (s.mode === "legend" ? s.left <= driveGames : s.left <= l.total)
  );
}
