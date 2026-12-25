import { challenges } from "../engine/practice.ts";
import { moves } from "../engine/hold-story.ts";
import type { Flag } from "../engine/types.ts";
import { omens } from "../engine/pledge.ts";
import { categories, type Draft, flagLabel } from "./draw-fields.ts";
import { describe } from "./draw-plans.ts";
import type { DebugPreferences } from "./preferences.ts";
import { highlights, type Highlight } from "./scenes.ts";

// One tile reserves one draw. A bare flag leaves its conditions to the
// ordinary lottery; a scene starts from a prepared set of conditions.
export interface Tile {
  key: string;
  flag: Flag;
  label: string;
  // The caption on the tile. Its section already names the subject.
  short: string;
  image?: string;
  symbol?: number;
  hue?: string;
  scene?: Highlight;
}
export interface Section {
  title: string;
  columns: number;
  tiles?: string[];
  heads?: readonly string[];
  rows?: (readonly [string, string[]])[];
  extra?: string[];
}

const symbols: Partial<Record<Flag, number>> = {
  cherry: 2,
  middleCherry: 2,
  bell: 1,
  redBell: 1,
  blueBell: 1,
  common: 1,
  chance: 7,
  strong: 7,
  replay: 6,
  melon: 4,
};
const images: Partial<Record<Flag, string>> = {
  boost: "assets/training-room",
  park: "assets/night-park",
  omen: "assets/cue-glance",
  songDrum: "assets/challenge-drum",
  songGuitar: "assets/challenge-guitar",
  songDuo: "assets/challenge-duo",
  prelude: "assets/challenge-duo",
  stamp: "assets/practice",
  cz: "assets/cz-entry",
  high: "assets/high-entry",
  extra: "assets/wa-entry",
  reverse: "assets/cz-entry",
  at: "assets/stage-red",
  top: "posters/live",
  hold: "assets/st-move-4",
  judge: "assets/bonus-celebrate",
  legend: "posters/sky-climb",
  finale: "assets/finale",
};
const hues: Partial<Record<Flag, string>> = {
  practiceBlue: "#62b0ff",
  fullCombo: "#69e799",
  excellent: "#ff727c",
};
const captions: Record<string, string> = {
  "flag:boost": "高確に入る",
  "flag:park": "公園に入る",
  "flag:omen": "抽選",
  "flag:practiceBlue": "青",
  "flag:fullCombo": "緑",
  "flag:excellent": "赤",
  "flag:reverse": "セッション柄揃い",
  "flag:legend": "DUAL DRIVE",
  "scene:park-red": "赤いセリフ",
  "scene:park-duo": "二人の声",
  "scene:omen-phone": "電話",
  "scene:omen-beat": "リズム",
  "scene:omen-stick": "髪",
  "scene:omen-shortcut": "近道",
  "scene:training-room": "特訓場へ突入",
  "scene:training-miss": "見送り",
  "scene:training-key": "借りた鍵の会話",
  "scene:st-fixed": "結果を固定して試す",
  "scene:rare-navigation": "びっくりナビ",
  "scene:judge-blue": "青7・STAR MINE",
  "scene:drive": "DUAL DRIVE開幕",
};

export const tiles = new Map<string, Tile>();
for (const [, flags] of Object.values(categories))
  for (const flag of flags) {
    const key = "flag:" + flag;
    const label = flagLabel(flag);
    tiles.set(key, {
      key,
      flag,
      label,
      short: captions[key] ?? label,
      image: images[flag],
      symbol: symbols[flag],
      hue: hues[flag],
    });
  }
for (const { scenes } of highlights())
  for (const scene of scenes) {
    const key = "scene:" + scene.id;
    tiles.set(key, {
      key,
      flag: scene.flag,
      label: scene.label,
      short: captions[key] ?? scene.label.replace("プレミア・", ""),
      image: scene.image,
      scene,
    });
  }

const flag = (...ids: Flag[]) => ids.map((id) => "flag:" + id);
const scene = (...ids: string[]) => ids.map((id) => "scene:" + id);
const story = (phase: string) =>
  scene(...["count", "answer", "unison"].map((id) => phase + "-" + id));

export type DrawPage = "role" | "omen" | "cz" | "st" | "bonus";
export const pages: Record<DrawPage, Section[]> = {
  role: [
    {
      title: "小役",
      columns: 3,
      tiles: flag(
        "cherry",
        "middleCherry",
        "melon",
        "bell",
        "redBell",
        "blueBell",
        "common",
        "chance",
        "strong",
        "replay",
        "miss",
      ),
    },
  ],
  omen: [
    {
      title: "高確",
      columns: 2,
      tiles: [
        ...flag("boost"),
        ...scene("training-room", "training-miss", "training-key"),
      ],
    },
    {
      title: "夜の公園",
      columns: 3,
      tiles: [...flag("park"), ...scene("park-red", "park-duo")],
    },
    {
      title: "直撃・天井の予告",
      columns: 4,
      tiles: [
        ...flag("omen"),
        ...scene(...omens.map(([omen]) => "omen-" + omen)),
      ],
    },
    {
      title: "練習",
      columns: 3,
      heads: ["8Gで楽曲へ", "ギター練習へ", "失敗から継続"],
      rows: [
        ["当選済み", flag("practice8", "practice16", "retry16")],
        ["未当選", flag("fail8", "fail16")],
      ],
    },
    {
      title: "チャンスアップの目盛り",
      columns: 3,
      tiles: flag("practiceBlue", "fullCombo", "excellent"),
    },
  ],
  cz: [
    {
      title: "楽曲チャレンジ",
      columns: 3,
      heads: Object.values(challenges).map(([title]) => title),
      rows: [
        ["自動", flag("songDrum", "songGuitar", "songDuo")],
        ["終盤", scene("songDrum", "songGuitar", "songDuo")],
      ],
      extra: flag("prelude", "stamp"),
    },
    {
      title: "セッション",
      columns: 3,
      heads: ["セッション", "超セッション", "和楽器"],
      rows: [
        ["自動", flag("cz", "high", "extra")],
        ["成功", scene("cz", "high", "extra")],
      ],
      extra: flag("reverse"),
    },
  ],
  st: [
    {
      title: "STに入る",
      columns: 2,
      tiles: [...flag("at", "top", "hold"), ...scene("st-fixed")],
    },
    {
      title: "必殺ライブチャレンジを見る",
      columns: 3,
      heads: [moves[0], moves[4], moves[8]],
      rows: [
        ["初回", story("intro")],
        ["前半", story("main")],
        ["アンコール", story("st")],
      ],
    },
  ],
  bonus: [
    {
      title: "ボーナス",
      columns: 3,
      tiles: [...flag("judge"), ...scene("judge-double", "judge-blue")],
    },
    {
      title: "プレミア告知",
      columns: 3,
      tiles: scene("premiere-studio", "premiere-plush", "premiere-dream"),
    },
    {
      title: "特化・完走",
      columns: 2,
      tiles: [
        ...flag("legend"),
        ...scene("drive"),
        ...flag("finale"),
        ...scene("rare-navigation"),
      ],
    },
  ],
};

export const hasConditions = ({ flag: id }: Tile) => !!describe(id).plan;
export function presetOf({ flag: id, scene: preset }: Tile): Draft | undefined {
  return preset && describe(id, preset.details).data;
}
const same = (a?: Draft, b?: Draft) => JSON.stringify(a) === JSON.stringify(b);
export const isPreset = (tile: Tile, details?: Draft) =>
  same(presetOf(tile), details);

// A saved reservation keeps only its conditions. Name the scene again when
// every condition still matches; otherwise it is the flag with conditions.
export function tileFor(
  { force, details, fixedStory }: DebugPreferences,
  origin?: string,
): Tile | undefined {
  if (!force) return undefined;
  const from = origin ? tiles.get(origin) : undefined;
  if (from?.flag === force && !!from.scene?.fixed === !!fixedStory) return from;
  if (details)
    for (const tile of tiles.values())
      if (
        tile.flag === force &&
        tile.scene &&
        (fixedStory ? tile.scene.fixed : isPreset(tile, details))
      )
        return tile;
  return tiles.get("flag:" + force);
}
