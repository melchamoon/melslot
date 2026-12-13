import { hintColors, practiceTotal } from "./engine/practice.ts";
import type { Hint } from "./engine/types.ts";

// Only the exposed rows are camera inputs. The next draw, route and
// session prize are deliberately absent, even when stopping the seventh G.
export interface PracticeRows {
  marks: readonly Hint[];
  previous?: readonly Hint[];
}
export function practiceTake({ marks, previous }: PracticeRows) {
  const last = marks.at(-1);
  if (!last || marks.length > 7) return undefined;
  const { count } = practiceTotal(marks, previous);
  const intensity = Math.min(3, count - 1);
  const lens = [0, 106, 124, 148][last] + intensity * [0, 1, 2, 3][last];
  return {
    player: previous ? "guitar" : "drum",
    color: hintColors[last],
    pan: count % 2 ? "lift" : "drop",
    lens: lens / 100,
  } as const;
}
