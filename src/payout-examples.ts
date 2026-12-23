import {
  rows,
  sevenPositions,
  strongPositions,
  symbolAt,
  winningRows,
} from "./engine/reels.ts";
import { amounts, roles } from "./engine/rules.ts";
import { skyFloor } from "./engine/sky.ts";
import type { JudgeKind } from "./engine/types.ts";

type PayRole =
  "bell" | "replay" | "cherry" | "melon" | "chance" | "strong" | "middleCherry";

const names = { ...roles, bell: ["押し順ベル"] } as const;
function ordinary(
  role: PayRole,
  positions: [number, number, number],
  hint: string,
  common = false,
) {
  return {
    key: common ? "common" : role,
    name: common ? "共通ベル" : names[role][0],
    amount: role === "replay" ? "再遊技" : roles[role][1] + "枚",
    bonus: false,
    role,
    positions,
    hint,
  };
}

function seven(kind: JudgeKind, name: string, hint: string, upper = false) {
  return {
    key: upper ? "upperBlue" : kind,
    name,
    amount: kind === "blue" ? skyFloor + "枚＋" : amounts[kind] + "枚",
    bonus: true,
    role: kind,
    positions: sevenPositions(kind),
    hint,
  };
}

// Ordinary examples are snapshots of legal stops, expressed in the physical
// strip's centre indices. The menu never starts a game or draws a role.
export const payoutExamples = [
  ordinary("bell", [9, 13, 0], "中段にベルが3つ。押し順か目押しを外すと1枚"),
  ordinary("bell", [15, 8, 4], "右下がりにベルが3つ。押し順は自由", true),
  ordinary("replay", [15, 10, 4], "中段に3つ。次は投入なし"),
  ordinary(
    "melon",
    [14, 14, 2],
    "左上・中央・右下にスイカ。右は12番の赤7でも入賞",
  ),
  ordinary("cherry", [16, 10, 5], "左下段にチェリー。目印は中段のBAR"),
  ordinary(
    "middleCherry",
    [17, 12, 0],
    "左中段にチェリー。外しても右上がりのリプレイで15枚",
  ),
  ordinary("chance", [15, 0, 2], "中段にリプレイ2つとセッション柄"),
  ordinary(
    "strong",
    strongPositions,
    "上段・下段・斜めにリプレイ2つとセッション柄",
  ),
  seven("bonus", "赤7シングル", "中段に赤7が3つ"),
  seven("double", "赤7ダブル", "W揃い。斜めの2ラインが中央で交差"),
  seven("blue", "青7", "中段に青7が3つ。次のゲームから枚数を加算"),
  seven("blue", "上位の青7", "中段に3つ。青7と同じ配当でプレミア演出", true),
];

export type PayoutExample = (typeof payoutExamples)[number];

export function payoutCells({ role, key, positions }: PayoutExample) {
  return rows.flatMap((row) =>
    positions.map((center, reel) => ({
      symbol: symbolAt(reel, center, row),
      lit: winningRows(role, key === "common", reel, positions).includes(row),
    })),
  );
}
