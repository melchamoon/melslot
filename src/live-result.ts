import type { LiveSummary } from "./engine/types.ts";

export const liveShots = [
  { file: "live-home", fallback: "session" },
  { file: "live-snapshot", fallback: "high-session" },
  { file: "live-sunrise", fallback: "rooftop" },
] as const;

export function liveTier(run: Pick<LiveSummary, "chain" | "upper">) {
  return run.upper ? 2 : run.chain ? 1 : 0;
}
