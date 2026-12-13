import type { LiveSummary } from "./engine/types.ts";
import { payoutSteps } from "./reward-steps.ts";

export const liveShots = [
  { file: "live-home", fallback: "session", line: "次は、もっと遠くへ。" },
  { file: "live-snapshot", fallback: "encore", line: "この一枚、宝物だね！" },
  {
    file: "live-sunrise",
    fallback: "rooftop",
    line: "私たちの音、朝まで届いた。",
  },
] as const;

export function liveTier(run: Pick<LiveSummary, "chain" | "upper">) {
  return run.upper ? 2 : run.chain ? 1 : 0;
}

// Read only the completed live. The last bonus, current wallet and loan
// balance are independent figures. Old saves may lack duration and net.
export function liveResult(run: LiveSummary, visits: number) {
  const tier = liveTier(run);
  const { text, digits, places } = payoutSteps(run.paid);
  const duration = run.games === null ? "" : run.games + " G";
  const combo = run.chain ? run.chain + " 連" : "初回のみ";
  const net =
    run.net === null
      ? ""
      : (run.net > 0 ? "+" : "") + run.net.toLocaleString("ja-JP");
  return {
    tier,
    text,
    digits,
    places,
    duration,
    combo,
    net,
    record: run.best && visits > 1,
    wide: places > 8 || net.length > 10 || duration.length + combo.length > 14,
    line: liveShots[tier].line,
  };
}
