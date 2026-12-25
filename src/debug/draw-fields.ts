import type { Omen } from "../engine/pledge.ts";
import type { Flag } from "../engine/types.ts";
import { flags, isRole } from "../engine/rules.ts";
import { challenges } from "../engine/practice.ts";

// A small role, the color of a mark and an omen belong to the next lever of the
// game in progress. Every other flag names a place, and pressing it goes there.
const marks: readonly Flag[] = ["practiceBlue", "fullCombo", "excellent"];
export const staysInPlay = (flag: Flag) =>
  isRole(flag) ||
  // An omen begins on whatever stage of the normal play is on screen.
  flag === "omen" ||
  flag === "common" ||
  flag === "redBell" ||
  flag === "blueBell" ||
  marks.includes(flag);

export const omenNames: Record<Omen, string> = {
  phone: "急な電話",
  beat: "止まらないリズム",
  sync: "せーので",
  stick: "髪のスティック",
  "chain-drum": "しりとり・ドラム",
  "chain-song": "しりとり・リズム",
  "chain-sound": "しりとり・音",
  shortcut: "近道の先",
};

export const categories: Record<string, [string, Flag[]]> = {
  cherry: ["チェリー", ["cherry", "middleCherry"]],
  bell: ["ベル", ["bell", "redBell", "blueBell", "common"]],
  session: ["セッション目", ["chance", "strong"]],
  roles: ["その他の役", ["replay", "melon", "miss"]],
  boost: ["高確", ["boost"]],
  park: ["夜の公園", ["park"]],
  omen: ["直撃・天井の予告", ["omen"]],
  practice: ["練習", ["practice8", "practice16", "retry16", "fail8", "fail16"]],
  hints: ["チャンスアップ", ["practiceBlue", "fullCombo", "excellent"]],
  song: ["楽曲", ["songDrum", "songGuitar", "songDuo", "prelude"]],
  cz: ["セッション", ["cz", "high", "extra"]],
  at: ["ST", ["at", "top", "hold"]],
  bonus: ["ボーナス", ["judge"]],
  special: ["特化・完走", ["legend", "finale"]],
  effects: ["特殊演出", ["reverse", "stamp"]],
};
const nouns: Partial<Record<Flag, string>> = {
  cherry: "通常チェリー",
  bell: "押し順ベル",
  boost: "高確",
  at: "通常ST",
  songDrum: challenges.drum[0],
  songGuitar: challenges.guitar[0],
  songDuo: challenges.duo[0],
  prelude: "合奏・セッション当選",
};
export const flagLabel = (flag: Flag) => nouns[flag] ?? flags[flag];
export function categoryOf(flag: string) {
  return Object.keys(categories).find((key) =>
    categories[key][1].some((id) => id === flag),
  );
}

export type Draft = Record<string, string>;
type Key = string | number;
export type MarkBlock = "previous" | "later" | "current";
type PracticeMark = { game: number; block: MarkBlock };
type Choices<T extends Key = Key> = readonly (readonly [T, string])[];
interface Field {
  id: string;
  label: string;
  value: string;
  options?: Choices;
  min?: number;
  max?: number;
  mark?: PracticeMark;
}
export class Form {
  fields: Field[] = [];
  data: Draft = {};
  private raw: unknown;
  private markColors?: ReadonlyMap<number, string>;
  constructor(raw: unknown, markColors?: ReadonlyMap<number, string>) {
    this.raw = raw;
    this.markColors = markColors;
  }
  private read(id: string) {
    const input = this.raw;
    if (!input || typeof input !== "object" || !Object.hasOwn(input, id))
      return undefined;
    const value: unknown = Reflect.get(input, id);
    return typeof value === "string" ? value : undefined;
  }
  private add(field: Field) {
    this.fields.push(field);
    this.data[field.id] = field.value;
  }
  pick<const T extends Key>(
    id: string,
    label: string,
    options: Choices<T>,
    initial: T = options[0][0],
    dependsOn?: string,
    mark?: PracticeMark,
  ): T {
    // Reset a dependent choice if the parent was coerced to a different value.
    const prior = dependsOn && this.read(dependsOn);
    const value =
      mark && this.markColors
        ? this.markColors.get(mark.game)
        : dependsOn && prior !== undefined && prior !== this.data[dependsOn]
          ? undefined
          : this.read(id);
    const selected =
      options.find(([v]) => String(v) === value) ??
      options.find(([v]) => v === initial) ??
      options[0];
    this.add({
      id,
      label,
      value: String(selected[0]),
      options,
      ...(mark && { mark }),
    });
    return selected[0];
  }
  number(id: string, label: string, min: number, max: number, initial: number) {
    const raw = this.read(id);
    const n = raw ? Number(raw) : initial;
    const value = Number.isSafeInteger(n) && n >= min && n <= max ? n : initial;
    this.add({ id, label, value: String(value), min, max });
    return value;
  }
  step(id: string, label: string, max: number, initial = 1) {
    return this.pick(
      id,
      label,
      Array.from({ length: max }, (_, i) => [i + 1, i + 1 + " G"] as const),
      initial,
    );
  }
}
