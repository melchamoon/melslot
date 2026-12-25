import { parts, stLampLevels } from "../engine/st-lamps.ts";
import { livePointLimit } from "../engine/live-points.ts";
import { climbGames } from "../engine/climb.ts";
import { maxStageGames, stageLengths } from "../engine/boost.ts";
import { parkGates } from "../engine/park.ts";
import { omens } from "../engine/pledge.ts";
import { judgeDetails } from "./judge.ts";
import { holdDetails } from "./hold.ts";
import { Form, type MarkBlock, omenNames } from "./draw-fields.ts";
import { rushGames } from "../engine/rush.ts";
import type { Flag, Hint } from "../engine/types.ts";
import { sections, festivalSections } from "../engine/session-run.ts";
import { sessionGames, type CZPreset } from "../engine/session-cz.ts";
import type { PracticeDetails } from "./practice.ts";
import { challenges } from "../engine/practice.ts";
import { talkIds, talkTitle } from "../training-room.ts";
import { bonusNames } from "../engine/bonus-names.ts";

const auto = ["auto", "自動"] as const;
const colors = [
  [0, "白"],
  [1, "青"],
  [2, "緑"],
  [3, "赤"],
] as const;
const partNames = [
  ["drum", "ドラム"],
  ["guitar", "ギター"],
] as const;
const options = [
  ["off", "なし"],
  ["on", "あり"],
] as const;
const songs = [
  ["drum", challenges.drum[0]],
  ["guitar", challenges.guitar[0]],
  ["duo", challenges.duo[0]],
] as const;
const phases = [
  ["main", `前半ST ${rushGames.main}G`],
  ["st", `アンコールST ${rushGames.st}G`],
] as const;
export const firstPracticeEnd = 8;
const lastPracticeEnd = 16;
const editableMarks = firstPracticeEnd - 1;
export function practiceEnd(game: number) {
  return game > firstPracticeEnd ? lastPracticeEnd : firstPracticeEnd;
}
function practiceMarks(f: Form, block: MarkBlock, count: number) {
  const offset = block === "later" ? firstPracticeEnd : 0;
  const prefix = block === "previous" ? "markFirst" : "mark";
  return Array.from({ length: count }, (_, i) => {
    const game = offset + i + 1;
    return f.pick(prefix + i, game + "G", colors, 0, undefined, {
      game,
      block,
    });
  });
}
function practice(flag: Flag, f: Form): PracticeDetails {
  if (flag === "boost") {
    const boostPhase = f.pick("boostPhase", "開始位置", [
      ["first", "煽り1G目"],
      ["second", "煽り2G目"],
      ["stage", "特訓場から"],
      ["miss", "見送り"],
    ]);
    const boostTalk =
      boostPhase === "stage"
        ? undefined
        : f.pick("boostTalk", "会話", [
            ["", "自動"],
            ...talkIds.map((id) => [id, talkTitle(id) + "　" + id] as const),
          ]);
    if (boostPhase === "miss") return { boostPhase, boostTalk };
    const boostEnd = f.pick("boostEnd", "第3停止のあと", [
      ["", "高確を続ける"],
      ["practice", "練習へ"],
    ]);
    if (boostEnd) return { boostPhase, boostTalk, boostEnd };
    return {
      boostPhase,
      boostTalk,
      boostEnd,
      boost: f.number("boost", "高確の残りG", 1, maxStageGames, maxStageGames),
    };
  }
  const song = flag === "prelude" || flag.startsWith("song");
  const second = flag === "practice16" || flag === "fail16";
  const songGame = f.pick("songGame", "開始位置", [
    ...(!song ? [[0, "練習から"] as const] : []),
    [1, "楽曲の1G目"],
    [2, "楽曲の2G目"],
    [3, "楽曲の3G目"],
  ]);
  const game = songGame
    ? f.pick(
        "game",
        "練習の長さ",
        [
          [firstPracticeEnd, "8 G"],
          [lastPracticeEnd, "16 G"],
        ],
        second ? lastPracticeEnd : firstPracticeEnd,
      )
    : f.step("game", "次の練習G", lastPracticeEnd);
  const later = practiceEnd(game) === lastPracticeEnd;
  const route = later
    ? f.pick(
        "route",
        "8G目の経路",
        [
          ["skip", "ギター練習へ続行"],
          ["retry", "楽曲失敗から継続"],
        ],
        flag === "retry16" ? "retry" : "skip",
      )
    : f.pick(
        "route",
        "8G目の経路",
        [
          ["short", "楽曲で決着"],
          ...(!songGame ? [["skip", "ギター練習へ続行"] as const] : []),
          ["retry", "楽曲失敗から継続"],
        ],
        flag === "retry16" ? "retry" : second ? "skip" : "short",
      );
  // From the practice, this is only the state at entry: a miss can still
  // win on a later lamp, as in a real practice.
  const prize = f.pick(
    "prize",
    songGame ? "楽曲の結果" : "突入時の当落",
    songGame
      ? [
          ["cz", "セッション当選"],
          ["high", "超セッション当選"],
          ["", "失敗"],
        ]
      : [
          ["cz", "当選済み（セッション）"],
          ["high", "当選済み（超セッション）"],
          ["", "未当選（目盛りで抽選）"],
        ],
    flag.startsWith("fail") ? "" : "cz",
  );
  const fixed =
    flag === "songDrum"
      ? "drum"
      : flag === "songGuitar"
        ? "guitar"
        : flag === "songDuo" || flag === "prelude"
          ? "duo"
          : undefined;
  const track =
    fixed ?? f.pick("track", "課題曲", songGame ? songs : [auto, ...songs]);
  const hint =
    !songGame && game % firstPracticeEnd
      ? f.pick<"auto" | Hint>("hint", "次の目盛り", [auto, ...colors])
      : "auto";
  const previous = later
    ? practiceMarks(f, "previous", editableMarks)
    : undefined;
  const count = songGame ? editableMarks : (game - 1) % firstPracticeEnd;
  const marks = practiceMarks(f, later ? "later" : "current", count);
  return { game, route, prize, track, songGame, hint, previous, marks };
}

function session(kind: CZPreset["kind"], f: Form) {
  const upper = kind === "extra";
  const length = sessionGames[kind];
  const partLabels = upper ? festivalSections : sections;
  const choice = f.pick("result", "セッションの抽選", [
    ["auto", "通常抽選"],
    ["now", partLabels.at(-1) + "突破"],
    ["miss", "このGは再挑戦"],
    ["fail", "残り0Gで終了"],
  ]);
  const game =
    choice === "fail"
      ? length
      : f.pick(
          "game",
          "開始ゲーム",
          Array.from(
            { length },
            (_, i) => [i + 1, i + 1 + "Gから開始"] as const,
          ),
        );
  const result = choice === "fail" ? "miss" : choice;
  const role =
    choice === "fail"
      ? "miss"
      : f.pick(
          "role",
          "当該Gの役",
          [
            ["miss", "ハズレ"],
            ["bell", "押し順ベル"],
            ["common", "共通ベル"],
            ["replay", "リプレイ"],
            ["cherry", "通常チェリー"],
            ["melon", "スイカ"],
            ["chance", "弱セッション目"],
            ...(result === "auto"
              ? ([
                  ["strong", "強セッション目"],
                  ["middleCherry", "中段チェリー"],
                  ["", "通常抽選"],
                ] as const)
              : []),
          ],
          result === "auto" ? "" : "miss",
        );
  const preset: CZPreset = { kind, result, game };
  if (choice === "fail") preset.overtime = true;
  if (choice !== "now")
    preset.part = f.pick(
      "part",
      "演奏パート",
      partLabels.map((name, i) => [i, name] as const),
    );
  return { zone: "cz", preset, role } as const;
}

function instrument(f: Form) {
  return f.pick("track", "担当パート", [auto, ...partNames]);
}
function stLampSet(f: Form) {
  const points = f.number("points", "獲得ポイント", 0, livePointLimit, 0);
  const doubleNext = f.pick("doubleNext", "次回ダブル", options) === "on";
  const stLamps = parts.map((name, i) =>
    f.pick(
      "stLamp" + i,
      name,
      stLampLevels.map((level) => [level, "Lv." + level] as const),
    ),
  );
  return { points, doubleNext, stLamps };
}
function rush(flag: Flag, f: Form) {
  const upper =
    flag === "hold"
      ? f.pick("rank", "STの種類", [
          ["at", "通常ST"],
          ["top", "上位ST"],
        ]) === "top"
      : flag === "top";
  const phase = f.pick("phase", "開始区間", [
    ...(flag !== "hold" ? [["opening", bonusNames.opening] as const] : []),
    ...(!upper ? [["intro", `初回ST ${rushGames.intro}G`] as const] : []),
    ...phases,
  ]);
  const max = phase === "opening" ? 100 : rushGames[phase];
  const left = f.number(
    "left",
    phase === "opening" ? "残り枚数" : "残りG",
    1,
    max,
    max,
  );
  const track = instrument(f);
  const prize =
    phase === "opening"
      ? "none"
      : f.pick("hold", "必殺ライブチャレンジの結果", [
          ...(flag !== "hold"
            ? [["none", "必殺ライブチャレンジなし"] as const]
            : []),
          ["judge", "成功 → LIVE JUDGE"],
          ["", "失敗"],
          ["overturn", "失敗 → 復活成功"],
        ]);
  const hold =
    prize === "none"
      ? null
      : holdDetails(f, prize === "judge", prize === "overturn");
  const stLamps = stLampSet(f);
  const elevated = upper || stLamps.doubleNext;
  if (hold?.right && elevated) hold.right.floor = "double";
  const judge =
    prize === "judge" || prize === "overturn"
      ? judgeDetails(f, elevated)
      : undefined;
  return {
    zone: "at",
    judge,
    upper,
    phase,
    left,
    track,
    hold,
    ...stLamps,
  } as const;
}
function build(flag: Flag, f: Form) {
  if (flag === "judge") return judgeDetails(f);
  if (flag === "park") {
    const gate = f.pick(
      "gate",
      "開始地点",
      parkGates.map((g) => [g, g + " G"] as const),
    );
    const left = f.number(
      "left",
      "公園の残りG",
      1,
      maxStageGames,
      stageLengths[0],
    );
    const destination = f.pick("destination", "行き先", [
      auto,
      ["normal", "通常へ"],
      ["practice", "練習へ"],
      ["cz", "練習 → セッション"],
      ["high", "練習 → 超セッション"],
    ]);
    const tone = f.pick("tone", "セリフ", [
      auto,
      ["normal", "通常"],
      ["red", "赤文字（レア小役）"],
      ["special", "特別"],
    ]);
    // The entrance has a title and a sound of its own. The line can wait for
    // the game after it, as long as the visit has one.
    const later =
      (tone === "red" || tone === "special") &&
      left > 1 &&
      f.pick("line", "セリフが出るG", [
        ["entry", "公園に入るG"],
        ["next", "公園に入った次のG"],
      ]) === "next";
    return {
      zone: "park",
      preset: { gate, left, destination, tone },
      later,
    } as const;
  }
  if (flag === "omen")
    return {
      zone: "omen",
      omen: f.pick("omen", "予告の案", [
        auto,
        ...omens.flat().map((omen) => [omen, omenNames[omen]] as const),
      ]),
      award: f.pick("award", "当選先", [
        ["at", "通常ST"],
        ["legend", "DUAL DRIVE"],
      ]),
    } as const;
  if (
    flag === "boost" ||
    flag === "prelude" ||
    /^(practice|retry|fail|song)/.test(flag)
  )
    return { zone: "practice", details: practice(flag, f) } as const;
  if (flag === "cz" || flag === "high" || flag === "extra")
    return session(flag, f);
  if (flag === "at" || flag === "top" || flag === "hold") return rush(flag, f);
  if (flag === "legend" || flag === "finale")
    return {
      zone: "special",
      track: instrument(f),
      left: f.number(
        "left",
        "残りG",
        1,
        flag === "legend" ? climbGames : rushGames.main,
        flag === "legend" ? climbGames : rushGames.main,
      ),
    } as const;
  return undefined;
}
export function describe(
  flag: Flag,
  raw?: unknown,
  markColors?: ReadonlyMap<number, string>,
) {
  const form = new Form(raw, markColors);
  const plan = build(flag, form);
  return { plan, fields: form.fields, data: form.data };
}
