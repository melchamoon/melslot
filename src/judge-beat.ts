import type { JudgeFrame } from "./judge-frame.ts";

const lamps = ["left", "center", "right"];

// The director sees exactly the same information as the player. In particular
// neither the future seven nor any unplayed blue increment is an input.
// Whatever the stop order, the first stop flashes to めるちゃも on drums,
// the second to ナギ on guitar, and the third calls for the lever over both.
const cuts = ["duet", "count", "pick", "unison"] as const;
export function judgeBeat(
  frame: JudgeFrame | undefined,
): { cut: string; badge?: string } | undefined {
  if (frame?.step === "align") return { cut: "focus", badge: "運命の一音" };
  if (frame?.stops == null || frame.step === "amount") return undefined;
  return { cut: cuts[frame.stops] };
}

export function blueBeat(frame?: JudgeFrame) {
  if (frame?.kind !== "blue") return undefined;
  const result = frame.step === "result";
  const hits = frame.hits ?? [];
  const amount = result ? frame.last : hits.at(-1);
  if (!amount) return undefined;
  return {
    amount,
    count: result ? 4 : hits.length,
    accent:
      frame.step === "amount" && frame.stops != null
        ? amount < 100
          ? "light"
          : amount < 200
            ? "bright"
            : "gold"
        : amount < 25
          ? "light"
          : amount < 40
            ? "bright"
            : "gold",
  };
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
  const end =
    frame.stops === 3 ||
    frame.step === "result" ||
    blueBeat(frame)?.count === 4;
  if (end && previous.length === 2)
    return lamps.find((_, index) => !previous.includes(index));
  return undefined;
}
