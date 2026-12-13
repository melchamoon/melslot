import type {
  Role,
  Hold,
  Bonus,
  Random,
  RushDraw,
  Points,
  GameState,
} from "./types.ts";
// The active instrument sets the base level. Gifts stack until their role
// triggers a solo. The double guarantee survives a failed solo.
export const parts = ["リプレイ", "チェリー", "スイカ", "弱セッション目"];
export function baseSkills() {
  return [0, 0, 0, 0];
}
export function level(s: GameState, i: number) {
  if (
    (i === 1 && (s.track === "drum" || s.upper)) ||
    (i === 2 && (s.track === "guitar" || s.upper))
  )
    return 2;
  return s.skills[i];
}
const doubleCutoffs = [0.593, 0.579, 0.604, 0.661, 0.717, 0.761];
function drawBonus(s: GameState, r: number): Exclude<Bonus, "premium"> {
  if (r < 0.125 + s.setting * 0.008) return "blue";
  if (r < 0.25 + s.setting * 0.023) return "episode";
  return s.upper || s.doubleNext || r < doubleCutoffs[s.setting - 1]
    ? "double"
    : "bonus";
}
const upgrade = {
  bonus: "double",
  double: "episode",
  episode: "blue",
  blue: "blue",
} as const;
const index: Partial<Record<Role, number>> = {
  replay: 0,
  cherry: 1,
  melon: 2,
  chance: 3,
  strong: 3,
};
function follow(s: GameState, hold: Hold, role: Role, rng: Random): RushDraw {
  const { left, prize, part } = hold;
  if (left === 1) return { event: prize, final: true };
  const improve =
    role === "strong" ||
    (role === "replay" ? rng() < 0.095 : index[role] != null && rng() < 0.5);
  const result = improve
    ? prize
      ? upgrade[prize]
      : drawBonus(s, rng())
    : prize;
  return { hold: { left: 1, prize: result, part }, up: result !== prize };
}
export function rushDraw(
  s: GameState,
  role: Role,
  rng: Random,
): RushDraw | null {
  if (s.hold) return follow(s, s.hold, role, rng);
  const part = index[role];
  const lv = part == null ? 0 : level(s, part);
  const base = s.phase === "intro" ? 0.0151 : 0.02485;
  const rate =
    role === "strong" || lv === 2
      ? 1
      : role === "chance"
        ? 0.62
        : part === 1 || part === 2
          ? 0.46
          : base;
  const win = rng() < (lv === 1 ? Math.max(rate, 0.18) : rate);
  const convert =
    win || lv === 1 || (part != null && rng() < (part === 0 ? 0.022 : 0.54));
  if (!convert) return null;
  return {
    hold: { left: 2, prize: win ? drawBonus(s, rng()) : "", part: part ?? -1 },
    consume: part ?? null,
  };
}
export function settleHold(s: GameState, draw: RushDraw | null) {
  s.hold = draw?.hold ?? null;
  if (!draw?.hold) {
    if (draw?.final && !draw.event) s.message = "次のフレーズへ";
    return false;
  }
  if (draw.consume != null) s.skills[draw.consume] = 0;
  s.message = draw.up
    ? "フレーズ昇格！"
    : draw.hold.left === 2
      ? "ロングノーツ！"
      : "ラスト、つなげて！";
  return true;
}

export function pointDraw(s: GameState, role: Role, rng: Random) {
  const gain =
    role === "strong"
      ? rng() < 0.04
        ? 300
        : 100
      : index[role] === 0
        ? 10
        : index[role] != null
          ? 30
          : 5;
  const from = Math.floor(s.points / 100);
  const to = Math.min(10, Math.floor((s.points + gain) / 100));
  const gifts = [];
  for (let n = from + 1; n <= to; n++) {
    // The tenth marker awards the upper stage itself.
    if (n === 10) break;
    const r = rng();
    if (r < 0.033) gifts.push(4);
    else if (r < (n % 3 === 0 ? 0.38 : 0.15)) gifts.push(Math.floor(rng() * 4));
  }
  return { gain, gifts };
}
export function awardPoints(s: GameState, points: Points) {
  const before = s.points;
  s.points += points.gain;
  const crossed = Math.floor(s.points / 100) > Math.floor(before / 100);
  if (!crossed && points.gain >= 30) s.message = "＋" + points.gain + " pt";
  if (crossed && before < 1000)
    s.message = "ギフト！ " + Math.floor(s.points / 100) * 100 + " pt";
  for (const part of points.gifts) {
    if (part === 4 || level(s, part) === 2) {
      s.doubleNext = true;
      s.message = "次回はダブル以上！";
    } else {
      s.skills[part]++;
      s.message = parts[part] + (s.skills[part] === 2 ? " V！" : " 強化！");
    }
  }
  if (before < 1000 && s.points >= 1000)
    s.message = s.upper ? "再セット獲得！" : "上位CZ獲得！";
}
