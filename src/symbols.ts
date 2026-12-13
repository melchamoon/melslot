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
  "変換フラワー",
  "喫茶店",
  "電波塔",
];

export function symbolSource(id: number) {
  const name = symbols[id];
  const svg = name === "cafe" || name === "tower" || name === "bloom";
  return asset("assets/reels/" + name + (svg ? ".svg" : ".png"));
}
