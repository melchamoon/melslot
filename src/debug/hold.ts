import type { Hold, StoryLevel } from "../engine/types.ts";
import { parts } from "../engine/rush.ts";
import { moves, isMove } from "../engine/hold-story.ts";
import type { Form } from "./draw-fields.ts";

const lengths = [
  [2, "2 G"],
  [3, "3 G"],
  [4, "4 G"],
] as const;
const colors = [
  [1, "青"],
  [3, "緑"],
  [4, "赤"],
] as const;
// Every story resolves through LIVE JUDGE, exactly like an ordinary ST.
// The seven is chosen by the JUDGE fields, never by the story itself.
// Reserve the award across the staged loss for a winning revival.
export function holdDetails(f: Form, win: boolean, overturn = false) {
  const hold: Hold = {
    left: 2,
    part: f.pick("part", "契機役", [
      [-1, "指定なし"],
      ...parts.map((name, i) => [i, name] as const),
    ]),
  };
  if (win || overturn) hold.right = { floor: "bonus" };
  if (overturn) hold.revival = "win";
  const ultimate =
    overturn &&
    f.pick("ultimate", "復活技", [
      ["auto", "自動"],
      ["on", moves[8]],
    ]) === "on";
  const move = f.pick<number | "auto">("move", "必殺技", [
    ["auto", "自動"] as const,
    ...moves.slice(0, 8).map((name, i) => [i + 1, name] as const),
  ]);
  if (isMove(move)) hold.move = move;
  if (
    win &&
    (move === "auto" || move === 6) &&
    f.pick("holdV", "V確定演出", [
      ["off", "なし"],
      ["on", "あり（強）"],
    ]) === "on"
  )
    hold.guaranteed = true;
  const chargeCut = f.pick("chargeCut", "昇格予告カットイン", [
    ["auto", "自動"],
    ["none", "なし"],
    ["white", "白"],
    ["red", "赤"],
  ]);
  if (chargeCut !== "auto") hold.chargeCut = chargeCut;
  const cutIn = f.pick("cutIn", "初回カットイン", [
    ["auto", "自動"],
    ["none", "なし"],
    ["normal", "通常"],
    ["red", "赤"],
  ]);
  if (cutIn !== "auto") hold.cutIn = cutIn;
  const total = f.pick<NonNullable<Hold["total"]> | "auto">(
    "holdTotal",
    "総G数（必殺技を含む）",
    ultimate ? [lengths[2]] : [["auto", "自動（先頭から）"], ...lengths],
  );
  const peak = f.pick<StoryLevel | "auto">(
    "holdPeak",
    "最終色",
    ultimate
      ? [colors[2]]
      : hold.guaranteed
        ? total === "auto"
          ? [["auto", "自動"]]
          : [colors[total - 2]]
        : [
            ["auto", "自動"],
            ...colors.filter((_, i) => total === "auto" || i <= total - 2),
          ],
  );
  if (peak !== "auto") hold.peak = peak;
  if (total === "auto") return hold;
  hold.total = total;
  const remaining = [
    ...lengths.filter(([n]) => n <= total).reverse(),
    [1, "1 G"] as const,
  ];
  hold.left = f.pick("holdLeft", "残りG数", remaining, total, "holdTotal");
  return hold;
}
