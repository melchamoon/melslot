import { inPractice, practiceTotal } from "./engine/practice.ts";
import type { Cue } from "./engine/types.ts";

export type Track = Cue["track"];
export const tracks = ["drum", "guitar", "duo"] as const;
type Cut = Track | "split";
type Accent = "strike" | "slide" | "comet" | "breath" | "rest";
type Shot = readonly [Cut, number, Accent];

// Each bar runs lever → first stop → reply → third stop. At the last
// third stop all three performances dissolve to the same silent two-shot.
// Keep the script independent of prize, route and the lever's pending cue.
const shots = {
  drum: [
    ["drum", 1.02, "rest"],
    ["drum", 1.21, "strike"],
    ["split", 1.22, "slide"],
    ["drum", 1.06, "strike"],

    ["split", 1.28, "rest"],
    ["guitar", 1.18, "slide"],
    ["drum", 1.25, "strike"],
    ["split", 1.32, "strike"],

    ["drum", 1.06, "strike"],
    ["drum", 1.32, "breath"],
    ["split", 1.22, "strike"],
  ],
  guitar: [
    ["guitar", 1.14, "rest"],
    ["guitar", 1.03, "slide"],
    ["split", 1.24, "strike"],
    ["drum", 1.13, "rest"],

    ["split", 1.24, "strike"],
    ["split", 1.39, "breath"],
    ["guitar", 1.17, "slide"],
    ["guitar", 1.04, "slide"],

    ["guitar", 1.22, "slide"],
    ["guitar", 1.35, "breath"],
    ["split", 1.28, "slide"],
  ],
  duo: [
    ["duo", 1.02, "rest"],
    ["drum", 1.14, "strike"],
    ["split", 1.24, "slide"],
    ["duo", 1.09, "comet"],

    ["guitar", 1.08, "slide"],
    ["guitar", 1.27, "slide"],
    ["drum", 1.28, "strike"],
    ["duo", 1.04, "comet"],

    ["split", 1.26, "rest"],
    ["split", 1.39, "breath"],
    ["duo", 1.11, "comet"],
  ],
} as const satisfies Record<Track, readonly Shot[]>;

export function challengeFrame(
  cue: Cue | null,
  stopped: number | undefined,
  ended: boolean,
) {
  if (!cue || inPractice(cue)) return undefined;
  // At rest left has already advanced. MAX BET and a reload must show the
  // third stop of the previous bar, never the next lever's opening shot.
  const index = ended ? 11 : Math.max(0, (3 - cue.left) * 4 + (stopped ?? -1));
  const { track, course } = cue;
  const [cut, zoom, accent] = shots[track][index] ?? [track, 1, "rest"];
  const { count, peak } = practiceTotal(course?.marks ?? [], course?.previous);
  const bright = count >= 4 || peak === 3;
  return { track, index, cut, zoom, accent, bright };
}
export type ChallengeFrame = NonNullable<ReturnType<typeof challengeFrame>>;

// Don't put a half-loaded panel over the current picture. When the second
// portrait decodes, resolve the current shot again, not the original request.
export function readyCut(
  frame: ChallengeFrame,
  loaded: ReadonlySet<Track>,
  calm: boolean,
) {
  if (frame.index === 11 || !loaded.has(frame.track)) return undefined;
  if (calm) return frame.track;
  const cut = frame.cut;
  const complete =
    cut === "split"
      ? loaded.has("drum") && loaded.has("guitar")
      : loaded.has(cut);
  return complete ? cut : frame.track;
}
