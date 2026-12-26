/**
 * Keeps the scenes in step with the game. Every performance has to be in the
 * debug menu, so what the menu offers is what has to be measured.
 */
import { tileFor, tiles } from "../../src/debug/catalog.ts";
import {
  climbLucks,
  payLucks,
  skyLucks,
  type StageId,
} from "../../src/debug/stages.ts";
import { choices } from "../../src/debug/parody.ts";
import { startDebug } from "../../src/debug/draw.ts";
import type { Scene } from "./scenes.ts";

// A new stage does not compile until its results are listed here.
const stages: Record<StageId, [string, Record<string, string>]> = {
  sky: ["SKY BONUS", skyLucks],
  climb: ["DUAL DRIVE", climbLucks],
  pay: ["DUAL BONUS", payLucks],
};
/** What the debug menu can start, with the name it shows for it. */
export const performances: ReadonlyMap<string, string> = new Map([
  ...Array.from(tiles.values(), ({ key, label }) => [key, label] as const),
  ...Object.entries(choices).map(
    ([id, title]) => ["parody:" + id, title] as const,
  ),
  ...Object.entries(stages).flatMap(([id, [name, results]]) =>
    Object.entries(results).map(
      ([result, label]) => [`${id}:${result}`, `${name}・${label}`] as const,
    ),
  ),
]);

/** The performances a scene starts, read from its own save. */
export function started({ seed }: Pick<Scene, "seed">) {
  const { s, debug } = seed();
  const { force, skyLuck, climbLuck, payNote } = debug;
  const tile = tileFor(debug);
  // The location and the mode determine which film the cherry starts.
  if (force === "middleCherry") startDebug(s, debug, () => 0.93);
  const film = s.parody;
  return [
    ...(film ? ["parody:" + (film.route === "mai" ? "mai" : film.id)] : []),
    ...(force ? ["flag:" + force] : []),
    ...(tile ? [tile.key] : []),
    ...(skyLuck ? ["sky:" + skyLuck] : []),
    ...(climbLuck ? ["climb:" + climbLuck] : []),
    ...(payNote ? ["pay:" + payNote] : []),
  ];
}

interface Substitute {
  /** The scene that puts about the same load on the phone. */
  scene: string;
  /** What is different without it. */
  why: string;
  keys: string[];
}
/** Performances that are not measured because another scene stands for them. */
export const substitutes: Substitute[] = [
  {
    scene: "daily",
    why: "通常時の小役。揃う絵柄と掛け合いの言葉だけが替わる",
    keys: [
      "flag:melon",
      "flag:bell",
      "flag:common",
      "flag:chance",
      "flag:miss",
    ],
  },
  {
    scene: "gifts",
    why: "ボーナス中に出る押し順ナビと同じ描画で、色だけが替わる",
    keys: ["flag:redBell", "flag:blueBell"],
  },
  {
    scene: "training",
    why: "突入までの会話だけが替わる",
    keys: ["scene:training-room", "scene:training-miss", "scene:training-key"],
  },
  {
    scene: "park",
    why: "セリフの色と話す人数だけが替わる",
    keys: ["scene:park-red", "scene:park-duo"],
  },
  {
    scene: "omen",
    why: "波紋が無く、絵と言葉だけが替わる",
    keys: [
      "scene:omen-phone",
      "scene:omen-sync",
      "scene:omen-stick",
      "scene:omen-chain-drum",
      "scene:omen-shortcut",
    ],
  },
  {
    scene: "practice",
    why: "練習の長さ・当落・弾く楽器だけが替わる",
    keys: ["flag:practice16", "flag:retry16", "flag:fail8", "flag:fail16"],
  },
  {
    scene: "practice",
    why: "最も強い赤の目盛りを測っていて、色と言葉だけが替わる",
    keys: ["flag:practiceBlue", "flag:fullCombo", "flag:excellent"],
  },
  {
    scene: "song",
    why: "曲・絵・見出しの文字だけが替わる",
    keys: [
      "flag:songGuitar",
      "flag:prelude",
      "scene:songDrum",
      "scene:songGuitar",
      "scene:songDuo",
    ],
  },
  {
    scene: "song",
    why: "次のレバーの逆回転からセッションへ入る流れが同じ",
    keys: ["flag:reverse"],
  },
  {
    scene: "stamp",
    why: "カードが降りてくる動きが無く、最初から定位置に出る",
    keys: ["flag:stamp"],
  },
  {
    scene: "session-win",
    why: "成功の絵と枠の色だけが替わる",
    keys: ["scene:cz"],
  },
  {
    scene: "wagakki",
    why: "プロローグBONUSを挟むだけで、同じ上位STへ入る",
    keys: ["flag:top"],
  },
  {
    scene: "hold",
    why: "技の絵・ゲーム数・ST の区間だけが替わる",
    keys: [
      "scene:intro-count",
      "scene:intro-answer",
      "scene:intro-unison",
      "scene:main-count",
      "scene:main-answer",
      "scene:main-unison",
      "scene:st-count",
      "scene:st-answer",
      "scene:st-unison",
      "scene:st-fixed",
    ],
  },
  {
    scene: "judge",
    why: "確定画の後ろの絵だけが替わる",
    keys: [
      "scene:premiere-studio",
      "scene:premiere-plush",
      "scene:premiere-dream",
    ],
  },
  {
    scene: "finale",
    why: "レア役のときにリールの上のナビが加わるだけ",
    keys: ["scene:rare-navigation"],
  },
  {
    scene: "sky",
    why: "青7が揃うレバーから測っている",
    keys: ["scene:judge-blue"],
  },
  {
    scene: "sky",
    why: "枚数が最も多い「大量」を、締めの画面まで測っている",
    keys: ["sky:end"],
  },
  {
    scene: "drive-back",
    why: "締めの画面から復活する光と紙吹雪が DUAL DRIVE と同じ",
    keys: ["sky:back"],
  },
  {
    scene: "drive",
    why: "当選の告知は LIVE JUDGE と同じで、突入からは測っている",
    keys: ["flag:legend", "scene:drive"],
  },
  {
    scene: "drive-back",
    why: "復活するまでは同じ締めの画面",
    keys: ["climb:end"],
  },
  {
    scene: "pay",
    why: "通常の上乗せは300枚、終盤の500枚は pay-500 で測っている",
    keys: ["pay:30", "pay:50", "pay:100"],
  },
];

/** The names of the performances that nobody has decided about yet. */
export function undecided(
  offered: ReadonlyMap<string, string>,
  scenes: readonly Pick<Scene, "seed">[],
) {
  const known = new Set([
    ...scenes.flatMap(started),
    ...substitutes.flatMap(({ keys }) => keys),
  ]);
  return [...offered]
    .filter(([key]) => !known.has(key))
    .map(([key, label]) => `${label}（${key}）`);
}
