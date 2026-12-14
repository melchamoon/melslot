import { practiceFlags } from "./practice.ts";
export const defaultSetting = 1;
export const symbols = [
  "7-red",
  "bell",
  "cherry",
  "7-blue",
  "watermelon",
  "bar",
  "replay",
  "bloom",
  "cafe",
  "tower",
];
export const roles = {
  miss: ["ハズレ", 0],
  bell: ["ベル", 15, 1],
  replay: ["リプレイ", 0, 6],
  cherry: ["チェリー", 2, 2],
  middleCherry: ["中段チェリー", 2, 2],
  melon: ["スイカ", 5, 4],
  chance: ["弱セッション目", 1, 7],
  strong: ["強セッション目", 1],
  premium: ["プレミア", 0, 0],
  bonus: ["赤7ボーナス", 0, 0],
  double: ["ダブルボーナス", 0, 0],
  episode: ["エピソード", 0, 0],
  blue: ["青7ボーナス", 0, 3],
} as const;
export const flags = {
  ...practiceFlags,
  legend: "DUAL DRIVE（特化ゾーン）",
  finale: "グランドフィナーレ",
  reverse: "次回セッション柄揃い（セッション当選）",
  boost: "高確",
  park: "夜の公園",
  lock: "3段ロック（ST当選）",
  common: "右下がりベル",
  prelude: "楽曲チャレンジ（セッション当選）",
  hold: "ストーリー",
  judge: "LIVE JUDGE",
  countdown: "カウントダウン",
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
  premium: roles.premium[0],
  bonus: roles.bonus[0],
  double: roles.double[0],
  episode: roles.episode[0],
  blue: roles.blue[0],
};
export const amounts = {
  bonus: 100,
  double: 200,
  episode: 300,
  blue: 385,
  premium: 500,
};

export function isRole(key: string): key is keyof typeof roles {
  return Object.hasOwn(roles, key);
}
export function isBonus(key: string): key is keyof typeof amounts {
  return Object.hasOwn(amounts, key);
}
export function isFlag(key: string): key is keyof typeof flags {
  return Object.hasOwn(flags, key);
}
