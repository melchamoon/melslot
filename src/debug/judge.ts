import type { GameState } from "../engine/types.ts";
import type { Form } from "./draw-fields.ts";

const auto = ["auto", "自動"] as const;

function increment(f: Form, id: string, label: string) {
  return f.pick<number | "auto">(id, label, [
    auto,
    ...Array.from({ length: 10 }, (_, n) => {
      const amount = 5 * (n + 1);
      return [amount, "＋" + amount + "枚"] as const;
    }),
  ]);
}

export function judgeDetails(f: Form, upper = false) {
  const zone = "judge";
  const kind = f.pick("kind", "7揃いの種類", [
    auto,
    ...(!upper ? [["bonus", "赤7シングル"] as const] : []),
    ["double", "赤7ダブル"],
    ["blue", "青7"],
  ]);
  if (kind === "double") {
    const fixed = f.pick("fixed", "獲得枚数", [auto, ["fixed", "指定"]]);
    const target =
      fixed === "fixed"
        ? f.number("target", "最終枚数", 200, 350, 250)
        : undefined;
    return { zone, kind, target } as const;
  }
  if (kind !== "blue") return { zone, kind } as const;
  const outcome = f.pick("outcome", "枚数決定の開始条件", [
    ["auto", "0枚から通常抽選"],
    ["cross", "295枚・押し順ベルで300枚に到達"],
    ["bell", "300枚・押し順ベルで終了"],
    ["miss", "300枚・ハズレで終了"],
    ["replay", "300枚・リプレイで継続"],
    ["common", "300枚・共通ベルで継続"],
    ["cherry", "300枚・チェリーで継続"],
  ]);
  const role = outcome === "auto" ? "" : outcome === "cross" ? "bell" : outcome;
  const value = outcome === "auto" ? 0 : outcome === "cross" ? 295 : 300;
  const hits = [
    increment(f, "lever", "レバー"),
    increment(f, "first", "第1停止"),
    increment(f, "second", "第2停止"),
    increment(f, "third", "第3停止"),
  ];
  return { zone, kind, role, value, hits } as const;
}

// Edit only the just-drawn amount round. The ordinary input, settlement
// and validation paths still handle all later pushes, stops and reloads.
export function previewAmount(
  s: GameState,
  plan: ReturnType<typeof judgeDetails>,
) {
  const a = s.amount;
  if (a?.kind === "double" && plan.kind === "double" && plan.target) {
    a.target = Math.max(a.minimum, plan.target);
  } else if (a?.kind === "blue" && s.spin && plan.kind === "blue") {
    if (!s.spin.forced && plan.hits.some((n) => n !== "auto")) {
      s.spin.forced = true;
      s.forced++;
    }
    for (const [i, value] of plan.hits.entries()) {
      if (value !== "auto") a.hits[i] = value;
    }
    a.value = plan.value + a.hits[0];
    a.done =
      plan.value >= 300 &&
      (s.spin.role === "miss" || (s.spin.role === "bell" && !s.spin.common));
  }
}
