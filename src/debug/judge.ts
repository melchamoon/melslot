import type { GameState } from "../engine/types.ts";
import { blueEnds, blueGuarantee } from "../engine/bonus-amount.ts";
import { premiereIds, premieres } from "../premiere.ts";
import type { Form } from "./draw-fields.ts";

const auto = ["auto", "自動"] as const;

export function judgeDetails(f: Form, upper = false) {
  const zone = "judge";
  const kind = f.pick("kind", "7揃いの種類", [
    auto,
    ...(!upper ? [["bonus", "赤7シングル"] as const] : []),
    ["double", "赤7ダブル"],
    ["blue", "青7"],
  ]);
  // Only the picture behind the confirmed words. It never changes the draw.
  const premiere = f.pick("premiere", "告知の絵", [
    auto,
    ["none", "通常"],
    ...premiereIds.map((id) => [id, premieres[id].title] as const),
  ]);
  if (kind !== "blue") return { zone, kind, premiere } as const;
  const outcome = f.pick("outcome", "枚数決定の開始条件", [
    ["auto", "1G目から通常抽選"],
    ["cross", "6G目・押し順ベルで50枚加算"],
    ["bell", "7G目・押し順ベルで終了"],
    ["miss", "7G目・ハズレで終了"],
    ["replay", "7G目・リプレイで継続"],
    ["common", "7G目・共通ベルで終了"],
    ["cherry", "7G目・チェリーで継続"],
  ]);
  const role = outcome === "auto" ? "" : outcome === "cross" ? "bell" : outcome;
  const games =
    outcome === "auto"
      ? 0
      : outcome === "cross"
        ? blueGuarantee - 1
        : blueGuarantee;
  return { zone, kind, premiere, role, games } as const;
}

// Seed only the first debug round. Later stops use normal settlement.
export function previewAmount(
  s: GameState,
  plan: ReturnType<typeof judgeDetails>,
) {
  const a = s.amount;
  if (!a || !s.spin || plan.kind !== "blue" || !plan.games) return;
  if (!s.spin.forced) {
    s.spin.forced = true;
    s.forced++;
  }
  a.games = plan.games;
  a.value = plan.games * 50;
  if (blueEnds(a.games, s.spin.role)) a.gain = 0;
}
