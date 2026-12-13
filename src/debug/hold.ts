import type { Hold, StoryLevel } from "../engine/types.ts";
import { parts } from "../engine/rush.ts";
import { stories } from "../st-story.ts";
import type { Form } from "./draw-fields.ts";

const lengths = [
  [2, "2 G"],
  [3, "3 G"],
  [4, "4 G"],
  [5, "5 G"],
] as const;
const colors = [
  [1, "青"],
  [2, "黄"],
  [3, "緑"],
  [4, "赤"],
] as const;
const ranks = ["count", "answer", "unison"] as const;

export function holdDetails(f: Form, prize: Hold["prize"] | "judge") {
  const hold: Hold = {
    prize: prize === "judge" ? "" : prize,
    left: 2,
    part: f.pick("part", "契機役", [
      [-1, "指定なし"],
      ...parts.map((name, i) => [i, name] as const),
    ]),
  };
  if (prize === "judge" || !prize) hold.pending = true;
  if (prize === "judge") {
    hold.right = { floor: "bonus" };
  }
  const story = f.pick("story", "期待度と演目", [
    ["auto", "自動"],
    ...ranks.map(
      (id) => [id, stories[id].rank + "・" + stories[id].title] as const,
    ),
  ]);
  if (story !== "auto") hold.story = story;
  if (
    prize &&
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
          ...(prize ? [[5, "虹（当選確定）"] as const] : []),
        ],
  );
  const cut = f.pick("holdCut", "最終カットイン", [
    ["auto", "自動"],
    ["none", "なし"],
    ["normal", "通常"],
    ["red", "赤"],
  ]);
  if (cut !== "auto") hold.cut = cut;
  // Each build beat advances one level. A shorter route can skip to the
  // chosen color at the last lever, but a longer one would run past it.
  const choices = lengths.filter(([n]) => peak === "auto" || n <= peak + 1);
  const max = choices[choices.length - 1][0];
  const auto = peak === "auto" ? "自動（先頭から）" : "自動（" + max + " G）";
  const total = f.pick<NonNullable<Hold["total"]> | "auto">(
    "holdTotal",
    "ストーリーの総G数",
    [["auto", auto], ...choices],
  );
  if (peak !== "auto") hold.peak = peak;
  if (total === "auto") {
    if (peak !== "auto") hold.total = hold.left = max;
    return hold;
  }
  hold.total = total;
  hold.left = f.pick("holdLeft", "ストーリー残り", [
    ...lengths.filter(([n]) => n <= total).reverse(),
    [1, "1 G"],
  ]);
  return hold;
}
