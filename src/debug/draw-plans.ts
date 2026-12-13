import { parkGates } from "../engine/park.ts";
import { judgeDetails } from "./judge.ts";
import { holdDetails } from "./hold.ts";
import { Form } from "./draw-fields.ts";
import { parts } from "../engine/rush.ts";
import type { Flag, Hint, GameState } from "../engine/types.ts";
import type { CZPreset } from "../engine/session-cz.ts";
import type { PracticeDetails } from "./practice.ts";
import { amounts, isBonus } from "../engine/rules.ts";
import { challenges } from "../engine/practice.ts";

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
  ["main", "前半ST 50G"],
  ["st", "アンコールST 10G"],
] as const;
function practice(flag: Flag, f: Form): PracticeDetails {
  if (flag === "boost") {
    const boostPhase = f.pick("boostPhase", "開始位置", [
      ["first", "煽り1G目"],
      ["second", "煽り2G目"],
      ["stage", "楽屋ステージから"],
      ["miss", "見送り"],
    ]);
    if (boostPhase === "miss") return { boostPhase };
    return { boostPhase, boost: f.number("boost", "高確の残りG", 1, 32, 32) };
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
          [8, "8 G"],
          [16, "16 G"],
        ],
        second ? 16 : 8,
      )
    : f.step("game", "次の練習G", 16);
  const route =
    game > 8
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
  const prize = f.pick(
    "prize",
    "最終結果",
    [
      ["cz", "セッション当選"],
      ["high", "超セッション当選"],
      ["", "失敗"],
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
    !songGame && game % 8
      ? f.pick<"auto" | Hint>("hint", "次の目盛り", [auto, ...colors])
      : "auto";
  const previous =
    game > 8
      ? Array.from({ length: 7 }, (_, i) =>
          f.pick("markFirst" + i, i + 1 + "G", colors),
        )
      : undefined;
  const count = songGame ? 7 : (game - 1) % 8;
  const marks: Hint[] = Array.from({ length: count }, (_, i) =>
    f.pick("mark" + i, (game > 8 ? 9 : 1) + i + "G", colors),
  );
  return { game, route, prize, track, songGame, hint, previous, marks };
}

function session(kind: CZPreset["kind"], f: Form) {
  const upper = kind === "extra";
  const length = upper ? 10 : 8;
  const choice = f.pick("result", "セッションの抽選", [
    ["auto", "通常抽選"],
    ["now", "即当選"],
    ["miss", "このGは非当選"],
    ["fail", "最終Gで失敗"],
    ...(upper ? [["revive", "最終Gで復活"] as const] : []),
  ]);
  const game =
    choice === "revive" || choice === "fail"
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
  const role = f.pick(
    "role",
    "当該Gの役",
    [
      ["miss", "ハズレ"],
      ["bell", "ベル"],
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
  const lock = f.pick<CZPreset["lock"]>("lock", "ロック段階", [
    auto,
    [0, "なし"],
    [1, "1段階"],
    [2, "2段階"],
    ...(result === "auto" || result === "now"
      ? [[3, "3段階・成功"] as const]
      : []),
  ]);
  const color =
    lock === 0
      ? "auto"
      : f.pick("color", "ロックの色", [
          auto,
          ["white", "白"],
          ["blue", "青"],
          ["green", "緑"],
          ["red", "赤"],
        ]);
  const actor =
    lock === 0
      ? "auto"
      : f.pick("actor", "登場人物", [auto, ["M", "めるちゃも"], ["N", "ナギ"]]);
  const preset: CZPreset = { kind, result, lock, color, actor, game };
  return { zone: "cz", preset, role } as const;
}

function instrument(f: Form) {
  return f.pick("track", "担当パート", [auto, ...partNames]);
}
function skillSet(f: Form) {
  const points = f.number("points", "獲得ポイント", 0, 1000, 0);
  const doubleNext = f.pick("doubleNext", "次回ダブル", options) === "on";
  const skills = parts.map((name, i) =>
    f.pick("skill" + i, name, [
      [0, "Lv.0"],
      [1, "Lv.1"],
      [2, "Lv.2"],
    ]),
  );
  return { points, doubleNext, skills };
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
    ...(flag !== "hold" ? [["opening", "プロローグBONUS"] as const] : []),
    ...(!upper ? [["intro", "初回ST 20G"] as const] : []),
    ...phases,
  ]);
  const max =
    phase === "opening"
      ? 100
      : phase === "intro"
        ? 20
        : phase === "st"
          ? 10
          : 50;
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
      : f.pick("hold", "ストーリーの結果", [
          ...(flag !== "hold" ? [["none", "ストーリーなし"] as const] : []),
          ["judge", "成功 → LIVE JUDGE"],
          ["", "失敗"],
          ...(!upper ? [["bonus", "直行・赤7"] as const] : []),
          ["double", "直行・ダブル"],
          ["episode", "直行・エピソード"],
          ["blue", "直行・青7"],
        ]);
  const hold = prize === "none" ? null : holdDetails(f, prize);
  const skills = skillSet(f);
  const elevated = upper || skills.doubleNext;
  if (hold?.right && elevated) hold.right.floor = "double";
  const judge = prize === "judge" ? judgeDetails(f, elevated) : undefined;
  return {
    zone: "at",
    judge,
    upper,
    phase,
    left,
    track,
    hold,
    ...skills,
  } as const;
}
function bonus(flag: keyof typeof amounts | "countdown", f: Form) {
  const track = instrument(f);
  const phase = f.pick("phase", "復帰区間", phases);
  const limit = phase === "st" ? 10 : 50;
  const resume = f.number("resume", "復帰時の残りG", 1, limit, limit);
  const fixed =
    flag === "double"
      ? "auto"
      : f.pick("fixed", "枚数の決め方", [
          [
            "auto",
            flag === "blue" || flag === "countdown" ? "通常・PUSHあり" : "通常",
          ],
          ["fixed", "残枚数を指定"],
        ]);
  const max =
    flag === "countdown" ? 3000 : flag === "blue" ? 3500 : amounts[flag];
  const left =
    fixed === "fixed"
      ? f.number(
          "left",
          "残り枚数",
          1,
          max,
          flag === "countdown" ? 1000 : amounts[flag],
        )
      : undefined;
  const accel = f.pick<"auto" | GameState["accel"]>("accel", "加速状態", [
    auto,
    [0, "通常"],
    [1, "加速"],
    [2, "超加速"],
  ]);
  const accelLeft =
    accel === 1 || accel === 2
      ? f.pick("accelLeft", "加速の残り", [
          [0, "終了まで"],
          [1, "1 G"],
          [2, "2 G"],
          [3, "3 G"],
          [4, "4 G"],
          [5, "5 G"],
        ])
      : 0;
  return {
    zone: "bonus",
    phase,
    track,
    resume,
    left,
    accel,
    accelLeft,
    ...skillSet(f),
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
    const left = f.number("left", "公園の残りG", 1, 32, 16);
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
      ["red", "赤文字"],
      ["special", "特別"],
    ]);
    return { zone: "park", preset: { gate, left, destination, tone } } as const;
  }
  if (
    flag === "boost" ||
    flag === "prelude" ||
    /^(practice|retry|fail|song)/.test(flag)
  )
    return { zone: "practice", details: practice(flag, f) } as const;
  if (flag === "cz" || flag === "high" || flag === "extra")
    return session(flag, f);
  if (flag === "at" || flag === "top" || flag === "hold") return rush(flag, f);
  if (isBonus(flag) || flag === "countdown") return bonus(flag, f);
  if (flag === "legend" || flag === "finale")
    return {
      zone: "special",
      track: instrument(f),
      left: f.number(
        "left",
        "残りG",
        1,
        flag === "legend" ? 7 : 50,
        flag === "legend" ? 7 : 50,
      ),
    } as const;
  return undefined;
}
export function describe(flag: Flag, raw?: unknown) {
  const form = new Form(raw);
  const plan = build(flag, form);
  return { plan, fields: form.fields, data: form.data };
}
export type DrawPlan = NonNullable<ReturnType<typeof build>>;
export function configuredTrack(
  s: GameState,
  track: "auto" | GameState["track"],
) {
  if (track !== "auto") s.track = track;
}
