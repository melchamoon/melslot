import { bonusNames } from "./engine/bonus-names.ts";
import type { BonusNotice, Clip } from "./engine/types.ts";

const captions = {
  judge: "LIVE JUDGE",
  opening: bonusNames.opening,
  bonus: bonusNames.bonus,
  double: bonusNames.double,
  blue: bonusNames.blue,
  premium: "PREMIUM LIVE",
  legend: "DUAL DRIVE",
};

// A blue 7 won during an upper RUSH has its own presentation.
export function bonusCaption(kind: BonusNotice["kind"], clip?: Clip | "") {
  return kind === "blue" && clip === "premium"
    ? captions.premium
    : captions[kind];
}
