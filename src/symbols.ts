import { shortTitle } from "./brand.ts";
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
  const svg = ["bar", "replay", "bloom", "pick", "snare"].includes(name);
  return asset("assets/reels/" + name + (svg ? ".svg" : ".png"));
}

// Keep the plate text as a live, scalable overlay in the cabinet and guide.
export function barLabel(id: number) {
  return id === 5
    ? `<span class="bar-label" aria-hidden="true">${shortTitle}</span>`
    : "";
}
