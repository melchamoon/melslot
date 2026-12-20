import { symbols } from "./engine/rules.ts";
import { asset } from "./files.ts";

export const symbolNames = [
  "赤7",
  "ベル",
  "チェリー",
  "青7",
  "スイカ",
  "BAR",
  "リプレイ",
  "セッション柄",
  "ギターピック",
  "スネア",
];

export function symbolSource(id: number) {
  const name = symbols[id];
  const svg = ["replay", "pick", "snare"].includes(name);
  return asset("assets/reels/" + name + (svg ? ".svg" : ".png"));
}
