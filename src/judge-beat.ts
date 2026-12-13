import type { JudgeFrame } from "./judge-frame.ts";

const call = ["1G勝負", "ONE", "TWO", "THREE!"];
const lamps = ["left", "center", "right"];

// The director sees exactly the same information as the player. In particular
// neither the future seven nor any unplayed blue increment is an input.
export function judgeBeat(
  frame: JudgeFrame | undefined,
  order: readonly number[],
) {
  if (frame?.step === "align") return { cut: "focus", badge: "運命の一音" };
  if (frame?.stops == null) return undefined;
  const n = frame.stops;
  const badge = call[n];
  if (n === 0) return { cut: "duet", badge };
  if (n === 3) return { cut: "unison", badge };
  // A right-first stop opens on guitar. The second always answers on the
  // other instrument, even if the player stopped the middle reel first.
  const pick = (order[0] === 2) === (n === 1);
  return { cut: pick ? "pick" : "count", badge };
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
    accent: amount < 25 ? "light" : amount < 40 ? "bright" : "gold",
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
  const end = frame.stops === 3 || blueBeat(frame)?.count === 4;
  if (end && previous.length === 2)
    return lamps.find((_, index) => !previous.includes(index));
  return undefined;
}
