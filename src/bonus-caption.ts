import { bonusNames } from "./engine/bonus-names.ts";
import type { BonusNotice } from "./engine/types.ts";

const captions = {
  judge: "LIVE JUDGE",
  opening: bonusNames.opening,
  bonus: bonusNames.bonus,
  double: bonusNames.double,
  blue: bonusNames.blue,
  legend: "DUAL DRIVE",
};

export function bonusCaption(kind: BonusNotice["kind"]) {
  return captions[kind];
}
