import type {
  Role,
  Hold,
  Bonus,
  Random,
  RushDraw,
  GameState,
} from "./types.ts";

// Temporary skills survive a failed phrase. The instrument and the final
// section impose a floor, so resetting temporary skills never dims them.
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
  return Math.max(s.skills[i], s.phase === "st" ? 1 : 0);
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

// The thresholds are cumulative against one roll. A conversion can be
// empty, but a winning roll outside HOLD always starts a conversion.
const conversion = {
  replay: { part: 0, win: [0.1, 0.25, 1], display: 0.4 },
  cherry: { part: 1, win: [0.4, 0.5, 1], display: 1 },
  melon: { part: 2, win: [0.4, 0.5, 1], display: 1 },
  chance: { part: 3, win: [0.2, 0.3, 1], display: 0.7 },
  strong: { part: 3, win: [1, 1, 1], display: 1 },
};
type Trigger = keyof typeof conversion;
function isTrigger(role: Role): role is Trigger {
  return Object.hasOwn(conversion, role);
}
function follow(s: GameState, hold: Hold, role: Role, rng: Random): RushDraw {
  const { left, prize, part } = hold;
  let result = prize;
  if (isTrigger(role)) {
    const rates = conversion[role];
    if (!prize) {
      if (rng() < rates.win[level(s, rates.part)]) result = drawBonus(s, rng());
    } else if (role === "strong" || rng() < (role === "replay" ? 0.095 : 0.5)) {
      result = upgrade[prize];
    }
  }
  const up = result !== prize;
  return left === 1
    ? { event: result, final: true, up }
    : { hold: { left: 1, prize: result, part }, up };
}
export function rushDraw(
  s: GameState,
  role: Role,
  rng: Random,
): RushDraw | null {
  if (s.hold) return follow(s, s.hold, role, rng);
  if (!isTrigger(role)) return null;
  const { part, win, display } = conversion[role];
  const lv = level(s, part);
  const roll = rng();
  if (!lv && roll >= display) return null;
  const prize = roll < win[lv] ? drawBonus(s, rng()) : "";
  return { hold: { left: 2, prize, part } };
}

export function settleHold(s: GameState, draw: RushDraw | null) {
  s.hold = draw?.hold ?? null;
  if (!draw?.hold) {
    if (draw?.final && !draw.event) s.message = "次のフレーズへ";
    return false;
  }
  s.message = draw.up
    ? "アレンジ成功！"
    : draw.hold.left === 2
      ? "音をつないで！"
      : "ラスト、つなげて！";
  return true;
}
