import type { JudgeFrame } from "./judge-frame.ts";

// The director sees exactly the same information as the player. In particular
// the future seven is not an input.
export function judgeBeat(
  frame: JudgeFrame | undefined,
): { cut: "call" | "focus"; badge?: string } | undefined {
  // The cover of LIVE JUDGE with the call for the lever.
  if (frame?.step === "ready") return { cut: "call" };
  if (frame?.step === "align") return { cut: "focus", badge: "運命の一音" };
  return undefined;
}
