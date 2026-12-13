import type { Hold } from "../engine/types.ts";
import { parts } from "../engine/rush.ts";
import { stories } from "../st-story.ts";
import type { Form } from "./draw-fields.ts";

const lengths = [
  [2, "2 G"],
  [3, "3 G"],
  [4, "4 G"],
  [5, "5 G"],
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
  const total = f.pick<NonNullable<Hold["total"]> | "auto">(
    "holdTotal",
    "ストーリーの総G数",
    [["auto", "自動（先頭から）"], ...lengths],
  );
  if (total === "auto") return hold;
  hold.total = total;
  hold.left = f.pick("holdLeft", "ストーリー残り", [
    ...lengths.filter(([n]) => n <= total).reverse(),
    [1, "1 G"],
  ]);
  return hold;
}
