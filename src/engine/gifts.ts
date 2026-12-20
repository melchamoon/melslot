import { baseSkills, skillParts } from "./skills.ts";
import { giftCount, giftLimit, livePointLimit } from "./live-points.ts";
import type { GameState, Gift, Points, Random, Role, Skill } from "./types.ts";
import { level } from "./rush.ts";

export function resetGifts(s: GameState) {
  s.boxes = [];
  s.accel = 0;
  s.accelLeft = 0;
}
export function beginRewards(s: GameState) {
  resetGifts(s);
  s.skills = baseSkills();
  s.doubleNext = false;
  switch (s.bonusType) {
    case "bonus":
      s.accel = 1;
      break;
    case "blue":
      s.accel = 1;
      s.accelLeft = 5;
      break;
  }
}

// A replay lamp develops every replay, so gifts light it a third as often
// as each rare-role lamp. The prologue keeps equal weights.
const giftPartWeights = [1, 3, 3, 3] as const;
function drawSkill(
  s: GameState,
  rng: Random,
  weights?: readonly number[],
): Skill {
  if (rng() < 0.1) return { kind: "double" };
  const eligible = [...skillParts.keys()].filter((part) => level(s, part) < 2);
  if (!eligible.length) return { kind: "double" };
  let roll =
    rng() * eligible.reduce((sum, part) => sum + (weights?.[part] ?? 1), 0);
  const part =
    eligible.find((p) => (roll -= weights?.[p] ?? 1) < 0) ?? eligible.at(-1)!;
  // Gifts award one step; applySkill upgrades a lamp that is already lit.
  return { kind: "lamp", part, level: 1 };
}
export function prologueSkill(
  s: GameState,
  role: Role,
  rng: Random,
): Skill | undefined {
  if (
    role === "strong" ||
    (["cherry", "melon", "chance"].includes(role) && rng() < 0.5)
  ) {
    const skill = drawSkill(s, rng);
    return skill.kind === "lamp" && rng() < 0.2
      ? { ...skill, level: 2 }
      : skill;
  }
  return undefined;
}
export function applySkill(s: GameState, skill: Skill): Skill {
  if (skill.kind === "double" || level(s, skill.part) === 2) {
    s.doubleNext = true;
    return { kind: "double" };
  }
  const lv = skill.level === 2 || level(s, skill.part) === 1 ? 2 : 1;
  s.skills[skill.part] = lv;
  s.message = lv === 2 ? "スキル V！" : "スキルアップ！";
  return { ...skill, level: lv };
}

// Each row lists the inclusive lower bounds of payout tiers, in ascending
// order of the roll. All draws happen before a player can stop a reel.
type Table = readonly (readonly [number, number])[];
const fruit = [
  [
    [0, 30],
    [0.793, 50],
    [0.961, 100],
    [0.996, 200],
  ],
  [
    [0, 50],
    [0.945, 100],
    [0.992, 200],
  ],
  [
    [0, 100],
    [0.965, 200],
  ],
] as const;
const strong = [
  [
    [0, 100],
    [0.922, 200],
    [0.961, 300],
  ],
  [
    [0, 150],
    [0.882, 200],
    [0.941, 300],
  ],
  [
    [0, 200],
    [0.781, 300],
  ],
] as const;
const chance = [
  [
    [0, 50],
    [0.445, 100],
    [0.89, 200],
    [0.98, 300],
  ],
  [
    [0, 100],
    [0.89, 200],
    [0.98, 300],
  ],
  [
    [0, 150],
    [0.875, 200],
    [0.98, 300],
  ],
] as const;
const replay = [
  [[0, 10]],
  [
    [0, 20],
    [0.773, 30],
    [0.91, 50],
    [0.973, 200],
    [0.996, 300],
  ],
  [
    [0, 50],
    [0.715, 100],
    [0.875, 200],
    [0.98, 300],
  ],
] as const;
const bell = [
  [[0, 5]],
  [
    [0, 5],
    [0.703, 10],
  ],
  [
    [0, 20],
    [0.617, 30],
  ],
] as const;
function pick(row: Table, r: number) {
  return row.findLast(([start]) => r >= start)![1];
}
export function gainFor(role: Role, speed: GameState["accel"], rng: Random) {
  if (role === "cherry" || role === "melon") return pick(fruit[speed], rng());
  if (role === "strong") return pick(strong[speed], rng());
  if (role === "chance") return pick(chance[speed], rng());
  if (role === "replay") return pick(replay[speed], speed ? rng() : 0);
  if (role === "bell") return speed ? pick(bell[speed], rng()) : 5;
  return 0;
}
// 200pt and 600pt always award. Every other white gift is empty 70% of the time.
const redGifts = [2, 6];
const specialGiftRates = [
  0.02, 0.08, 0.08, 0.08, 0.08, 0.08, 0.165, 0.213,
] as const;
export function giftTone(n: number) {
  return n === giftLimit ? "max" : redGifts.includes(n) ? "red" : "white";
}
function drawGift(s: GameState, n: number, rng: Random): Gift {
  const tone = giftTone(n);
  if (tone === "max") return { tone, reward: "max" };
  if (s.upper && rng() < specialGiftRates[s.setting])
    return { tone: "special", reward: rng() < 0.897 ? "max" : null };

  return {
    tone,
    reward:
      tone === "red" || rng() < (s.setting === 0 ? 0.075 : 0.3)
        ? drawSkill(s, rng, giftPartWeights)
        : null,
  };
}
export function pointDraw(s: GameState, role: Role, rng: Random): Points {
  if (s.points >= livePointLimit || role === "middleCherry")
    return { gain: 0, gifts: [] };
  const gain = gainFor(role, s.accel, rng);
  const from = giftCount(s.points);
  const to = Math.min(giftLimit, giftCount(s.points + gain));
  const gifts = [];
  for (let n = from + 1; n <= to; n++) gifts.push(drawGift(s, n, rng));
  const accelerate =
    role === "chance" &&
    s.accel < 2 &&
    rng() < (s.setting === 0 ? 0.03125 : 0.125);
  return { gain, gifts, accelerate };
}
export function awardPoints(s: GameState, points: Points) {
  if (s.accelLeft && !--s.accelLeft) s.accel = s.bonusType === "bonus" ? 1 : 0;
  if (points.accelerate) {
    s.accel = s.accel ? 2 : 1;
    s.accelLeft = Math.max(s.accelLeft, 3);
  }
  if (s.points >= livePointLimit) return;
  s.points = Math.min(livePointLimit, s.points + points.gain);
  s.boxes.push(...points.gifts);
}
// Preview only opened chests. Actual skill settlement stays at the last payout.
export function previewSkills(s: GameState, pending: number) {
  const preview = { ...s, skills: s.skills.slice() };
  for (const { reward } of s.boxes.slice(0, s.boxes.length - pending)) {
    if (reward && reward !== "max") applySkill(preview, reward);
  }
  return preview;
}

// Apply the settled gifts to the upcoming ST after the last payout.
export function openGifts(s: GameState) {
  s.accel = 0;
  s.accelLeft = 0;
  for (const box of s.boxes) {
    if (box.reward === "max") s.points = livePointLimit;
    else if (box.reward) box.reward = applySkill(s, box.reward);
  }
}
