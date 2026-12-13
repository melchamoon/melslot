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
  if (id === 5) return asset("assets/reels/bar.svg");
  if (id === 6) return asset("assets/reels/replay.svg");
  const name = symbols[id];
  const svg = name === "cafe" || name === "tower" || name === "bloom";
  return asset("assets/reels/" + name + (svg ? ".svg" : ".png"));
}

// Keep the plate text as a live, scalable overlay in the cabinet and guide.
export function barLabel(id: number) {
  return id === 5
    ? '<span class="bar-label" aria-hidden="true">スマスロめるちゃも</span>'
    : "";
}
