import type { JudgeFrame } from "./judge-frame.ts";

const lamps = ["left", "center", "right"];

// The director sees exactly the same information as the player. In particular
// neither the future seven nor any unplayed blue increment is an input.
// Whatever the stop order, the first stop flashes to めるちゃも on drums,
// the second to ナギ on guitar, and the third calls for the lever over both.
const cuts = [
  { cut: "duet", countdown: 3 },
  { cut: "count", countdown: 2 },
  { cut: "pick", countdown: 1 },
  { cut: "unison" },
] as const;
export function judgeBeat(
  frame: JudgeFrame | undefined,
): { cut: string; countdown?: number; badge?: string } | undefined {
  if (frame?.step === "align") return { cut: "focus", badge: "運命の一音" };
  if (frame?.stops == null || frame.step === "amount") return undefined;
  return cuts[frame.stops];
}

// Settlement clears the spin. The missing reel after two visible stops is
// the only possible third stop. On a fresh load there is no gesture to replay.
export function judgeLamp(
  frame: JudgeFrame | undefined,
  order: readonly number[],
  previous: readonly number[],
) {
  if (!frame || frame.step === "align" || frame.step === "seven")
    return undefined;
  const button = order.at(-1);
  if (button != null) return lamps[button];
  const end = frame.stops === 3 || frame.step === "result";
  if (end && previous.length === 2)
    return lamps.find((_, index) => !previous.includes(index));
  return undefined;
}
