import type { GuideTone } from "./guide-timing.ts";
import type { JudgeKind, Random } from "./engine/types.ts";

// The light guide during the seven lever's reverse spin hints at the kind.
// Green and red favour a double, and only a double lights the rainbow.
// Each stronger colour is less frequent from blue onward. The blue seven has its own
// presentation and no flash yet.
export const judgeGlows: Record<
  "bonus" | "double",
  readonly (readonly [GuideTone, number])[]
> = {
  bonus: [
    ["white", 40],
    ["blue", 40],
    ["green", 15],
    ["red", 5],
  ],
  double: [
    ["white", 15],
    ["blue", 35],
    ["green", 29],
    ["red", 17],
    ["rainbow", 4],
  ],
};

export function judgeGlow(kind: JudgeKind, rng: Random): GuideTone | undefined {
  if (kind === "blue") return undefined;
  const weights = judgeGlows[kind];
  let roll = rng() * 100;
  for (const [tone, weight] of weights) if ((roll -= weight) < 0) return tone;
  return weights[weights.length - 1][0];
}
