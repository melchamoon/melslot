import { practiceFlags } from "./practice.ts";
import type { Bonus, Spin } from "./types.ts";
export const finaleGames = 10;
export const defaultSetting = 1;
export const productionSetting = 6;
export const modes = [
  "normal",
  "cz",
  "rush",
  "bonus",
  "extra",
  "legend",
  "finale",
] as const;
export const outcomes = [
  "",
  "pass",
  "at",
  "extra",
  "high",
  "cz",
  "top",
  "hold",
  "judge",
  "prelude",
  "legend",
  "finale",
  "stamp",
  "boost",
] as const;
export const phases = ["", "intro", "main", "st"] as const;
export const bonusTypes = [
  "",
  "opening",
  "bonus",
  "double",
  "blue",
  "legend",
] as const;
export const symbols = [
  "7-red",
  "bell",
  "cherry",
  "7-blue",
  "watermelon",
  "bar",
  "replay",
  "bloom",
  "pick",
  "snare",
];
export const roles = {
  miss: ["ハズレ", 0],
  bell: ["ベル", 15, 1],
  replay: ["リプレイ", 0, 6],
  cherry: ["チェリー", 2, 2],
  middleCherry: ["中段チェリー", 15, 2],
  melon: ["スイカ", 5, 4],
  chance: ["弱セッション目", 1, 7],
  strong: ["強セッション目", 1],
  premium: ["プレミア", 0, 0],
} as const;
export const flags = {
  ...practiceFlags,
  legend: "DUAL DRIVE（特化ゾーン）",
  finale: "グランドフィナーレ",
  reverse: "次回セッション柄揃い（セッション当選）",
  boost: "高確",
  park: "夜の公園",
  omen: "直撃・天井の予告",
  common: "共通ベル",
  redBell: "押し順ナビ・赤7",
  blueBell: "押し順ナビ・青7",
  prelude: "楽曲チャレンジ（セッション当選）",
  hold: "必殺ライブチャレンジ",
  judge: "LIVE JUDGE",
  stamp: "スタンプカード",
  cz: "セッション",
  high: "超セッション",
  at: "通常ST",
  extra: "和楽器セッション",
  top: "上位ST",
  miss: roles.miss[0],
  bell: roles.bell[0],
  replay: roles.replay[0],
  cherry: roles.cherry[0],
  middleCherry: roles.middleCherry[0],
  melon: roles.melon[0],
  chance: roles.chance[0],
  strong: roles.strong[0],
};
// Fixed payouts of the red sevens. Blue draws its own amount after JUDGE.
export const amounts = {
  bonus: 100,
  double: 200,
};
const bonuses: readonly string[] = [
  "bonus",
  "double",
  "blue",
] satisfies Bonus[];

export function rareRole(role: Spin["role"]) {
  return (
    role === "cherry" ||
    role === "melon" ||
    role === "chance" ||
    role === "strong"
  );
}
export function isRole(key: string): key is keyof typeof roles {
  return Object.hasOwn(roles, key);
}
export function isBonus(key: string): key is Bonus {
  return bonuses.includes(key);
}
export function isFlag(key: string): key is keyof typeof flags {
  return Object.hasOwn(flags, key);
}

// A bell with a stop order pays this much when it is not stopped as asked.
export const spilledBell = 1;
// It counts as a miss in every draw. The player cannot know the answer, and
// the draw must not depend on a lucky guess.
export function lotteryRole({ role, common }: Pick<Spin, "role" | "common">) {
  return role === "bell" && !common ? "miss" : role;
}

// A navigated bell uses up its medals even if the player misses it.
export function bonusConsumption(spin: Spin) {
  return spin.nav ? roles.bell[1] : 0;
}
