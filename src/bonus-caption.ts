import type { BonusNotice, Clip } from "./engine/types.ts";

const captions = {
  judge: "LIVE JUDGE",
  opening: "プロローグBONUS",
  bonus: "BIG BONUS",
  double: "W BONUS",
  episode: "EPISODE",
  blue: "BLUE BONUS",
  premium: "PREMIUM LIVE",
  legend: "DUAL DRIVE",
};

// A blue 7 won during an upper RUSH has its own presentation.
export function bonusCaption(kind: BonusNotice["kind"], clip?: Clip | "") {
  if (kind === "double" && clip === "countdown") return "EXTRA TRACK";
  return kind === "blue" && clip === "premium"
    ? captions.premium
    : captions[kind];
}
