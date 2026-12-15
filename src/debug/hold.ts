import type { Hold, StoryLevel } from "../engine/types.ts";
import { parts } from "../engine/rush.ts";
import { stories } from "../st-story.ts";
import type { Form } from "./draw-fields.ts";

const lengths = [
  [2, "2 G"],
  [3, "3 G"],
  [4, "4 G"],
  [5, "5 G"],
  [6, "6 G"],
] as const;
const colors = [
  [1, "青"],
  [2, "黄"],
  [3, "緑"],
  [4, "赤"],
] as const;
const ranks = ["count", "answer", "unison"] as const;

// Every story resolves through LIVE JUDGE, exactly like an ordinary ST.
// The seven is chosen by the JUDGE fields, never by the story itself.
// An overturn loses the closing game and wins the failure card's game.
export function holdDetails(f: Form, win: boolean, overturn = false) {
  const hold: Hold = {
    left: 2,
    part: f.pick("part", "契機役", [
      [-1, "指定なし"],
      ...parts.map((name, i) => [i, name] as const),
    ]),
  };
  if (win) hold.right = { floor: "bonus" };
  if (overturn) hold.overturn = true;
  const story = f.pick("story", "期待度と演目", [
    ["auto", "自動"],
    ...ranks.map(
      (id) => [id, stories[id].rank + "・" + stories[id].title] as const,
    ),
  ]);
  if (story !== "auto") hold.story = story;
  if (
    win &&
    (story === "auto" || story === "unison") &&
    f.pick("holdV", "V確定演出", [
      ["off", "なし"],
      ["on", "あり（強）"],
    ]) === "on"
  )
    hold.guaranteed = true;
  const peak = f.pick<StoryLevel | "auto">(
    "holdPeak",
    "最終色",
    hold.guaranteed
      ? [[5, "虹（V確定）"]]
      : [
          ["auto", "自動"],
          ...colors,
          ...(win ? [[5, "虹（当選確定）"] as const] : []),
        ],
  );
  const cut = f.pick("holdCut", "最終カットイン", [
    ["auto", "自動"],
    ["none", "なし"],
    ["normal", "通常"],
    ["red", "赤"],
  ]);
  if (cut !== "auto") hold.cut = cut;
  // Each colour has its own game. The final game holds the last colour.
  if (peak !== "auto") hold.peak = peak;
  const total = f.pick<NonNullable<Hold["total"]> | "auto">(
    "holdTotal",
    "ストーリーの総G数",
    peak === "auto"
      ? [["auto", "自動（先頭から）"], ...lengths.filter(([n]) => n <= 5)]
      : [lengths[peak - 1]],
  );
  if (total === "auto") return hold;
  hold.total = total;
  // Even a mid-story rainbow preview must play at least red → rainbow → final.
  const remaining = [
    ...lengths.filter(([n]) => n <= total).reverse(),
    [1, "1 G"] as const,
  ];
  hold.left = f.pick(
    "holdLeft",
    "ストーリー残り",
    total === 6 ? remaining.filter(([n]) => n >= 3) : remaining,
    total,
    "holdTotal",
  );
  return hold;
}
