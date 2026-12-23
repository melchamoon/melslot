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
  return { zone, kind, premiere } as const;
}
