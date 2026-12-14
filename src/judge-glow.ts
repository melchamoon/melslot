import type { GuideTone } from "./guide-timing.ts";
import type { JudgeKind, Random } from "./engine/types.ts";

// The light guide during the seven lever's reverse spin hints at the kind.
// A single leans white or blue, a double green or red, and only a double
// lights the rainbow. Weights are percentages. The blue seven has its own
// presentation and no flash yet.
export const judgeGlows: Record<
  "bonus" | "double",
  readonly (readonly [GuideTone, number])[]
> = {
  bonus: [
    ["white", 45],
    ["blue", 40],
    ["green", 10],
    ["red", 5],
  ],
  double: [
    ["white", 10],
    ["blue", 15],
    ["green", 35],
    ["red", 35],
    ["rainbow", 5],
  ],
};

export function judgeGlow(kind: JudgeKind, rng: Random): GuideTone | undefined {
  if (kind === "blue") return undefined;
  const weights = judgeGlows[kind];
  let roll = rng() * 100;
  for (const [tone, weight] of weights) if ((roll -= weight) < 0) return tone;
  return weights[weights.length - 1][0];
}
