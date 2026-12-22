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
  // Carry the first red lamp across a change of instrument. Green and
  // blue lamps affect the approach, never the choice of the second cut.
  const repeat =
    last === 3 && practiceTotal(marks.slice(0, -1), previous).peak === 3;
  const reaction =
    last === 3
      ? ({
          cue: repeat ? "repeat" : "first",
          // Pupil midpoints in the same 16:9 rehearsal photo. The partner
          // reacts: the guitarist to a drum take, the drummer to a riff.
          eyeX: previous ? 36 : 65.6,
        } as const)
      : undefined;
  return {
    player: previous ? "guitar" : "drum",
    color: hintColors[last],
    pan: count % 2 ? "lift" : "drop",
    lens: lens / 100,
    reaction,
  } as const;
}
