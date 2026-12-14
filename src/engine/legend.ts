import { roles } from "./rules.ts";
import { baseSkills } from "./rush.ts";
import { resetGifts } from "./gifts.ts";
import type { BonusNotice, Role, Random, Spin, GameState } from "./types.ts";
// Seven charged beats. Rare roles add another beat as well as a larger
// minimum, while a second roll powers the later payout sequence.
const floor: Partial<Record<Role, number>> = {
  replay: 100,
  chance: 200,
  melon: 300,
  cherry: 300,
  strong: 300,
  middleCherry: 500,
};
export const extended = (role: Role) => (floor[role] ?? 0) >= 200;
export function legendNote(role: Role, r: number) {
  const base =
    r < 0.4
      ? 50
      : r < 0.66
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
  return Math.max(floor[role] ?? 50, base);
}
export function extraNote(role: Role, r: number) {
  if (role === "middleCherry") return 500;
  if (role === "strong") return r < 0.5 ? 100 : 300;
  if (role === "cherry" || role === "melon")
    return r < 0.625 ? 30 : r < 0.875 ? 50 : 100;
  return 0;
}
export function currentLegend(s: GameState) {
  return (
    s.mode === "legend" || (s.mode === "bonus" && s.bonusType === "legend")
  );
}
// The notice plays with real reels. The next accepted lever, not a
// redraw or a resumed spin, opens the seven-lamp performance.
export function startsDrive(
  s: GameState,
  previous: Pick<BonusNotice, "kind"> | null,
) {
  return (
    previous?.kind === "legend" &&
    s.mode === "legend" &&
    !!s.spin &&
    !s.spin.stopped.length &&
    !s.spin.verdict &&
    !s.spin.event
  );
}

function announcingDrive(s: GameState, spin: Spin) {
  return (
    s.mode === "legend" &&
    spin.verdict?.kind === "legend" &&
    s.legend?.gains === 0
  );
}

export function startLegend(s: GameState) {
  if (!s.upper) s.top++;
  s.upper = true;
  s.phase = "main";
  s.resume = 50;
  s.mode = "legend";
  s.bonusType = "legend";
  s.skills = baseSkills();
  resetGifts(s);
  s.doubleNext = false;
  s.upperTicket = false;
  s.hold = null;
  s.left = 7;
  s.points = 0;
  s.chain++;
  s.hits++;
  s.legends++;
  s.legend = { total: 0, gains: 0, value: 0, plus: false };
}
export function rollLegend(s: GameState, spin: Spin, rng: Random) {
  if (spin.event || !currentLegend(s) || announcingDrive(s, spin)) return;
  if (s.mode === "legend") spin.value = legendNote(spin.role, rng());
  else {
    spin.value = extraNote(spin.role, rng());
    if (s.left + spin.value <= 15) spin.repeat = rng() < 0.03125;
  }
}
export function legendGain(s: GameState, spin: Spin) {
  // An older in-flight announcement may already have drawn a real note.
  // Honour it exactly once. New notices have no note to draw or consume.
  if (spin.value === undefined && announcingDrive(s, spin)) return false;
  const data = s.legend;
  if (!data || spin.value == null) throw new Error("Missing DUAL DRIVE roll");
  const note = s.mode === "legend";
  data.value = spin.value;
  data.total += spin.value;
  data.plus = note && extended(spin.role);
  if (data.value) {
    data.gains++;
    s.message = (data.plus ? "延長！　" : "") + "＋" + spin.value + "枚！";
  }
  if (note) {
    if (!data.plus) s.left--;
    if (s.left === 0) {
      s.mode = "bonus";
      s.left = data.total;
      s.message = "合計 " + s.left.toLocaleString("ja-JP") + " 枚！";
    }
    return false;
  }
  s.left += spin.value - roles[spin.role][1];
  return s.left <= 0;
}
export function validLegendRoll(s: GameState) {
  if (!s.spin) return false;
  const { value, repeat, event, role } = s.spin;
  if (!currentLegend(s) || event) return value == null && repeat == null;
  if (value === undefined) return repeat == null && announcingDrive(s, s.spin);
  if (s.mode === "legend")
    return (
      repeat == null &&
      [50, 100, 150, 200, 300, 500, 1000].includes(value) &&
      value >= (floor[role] ?? 50)
    );
  const validValue =
    role === "middleCherry"
      ? value === 500
      : role === "strong"
        ? [100, 300].includes(value)
        : role === "cherry" || role === "melon"
          ? [30, 50, 100].includes(value)
          : value === 0;
  return (
    validValue &&
    (s.left + value <= 15 ? typeof repeat === "boolean" : repeat == null)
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
    typeof l.plus === "boolean" &&
    (s.mode === "legend" ? s.left <= 7 : s.left <= l.total)
  );
}
