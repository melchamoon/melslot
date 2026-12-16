import { awardAmountTier } from "./engine/award-amount.ts";
import { currentLegend } from "./engine/legend.ts";
import type { GameState } from "./engine/types.ts";

export function driveFrame(s: GameState) {
  if (
    !currentLegend(s) ||
    !s.legend ||
    (s.judge?.drive && (s.judge.step !== "win" || !s.scene)) ||
    s.bonusNotice?.kind === "legend"
  )
    return undefined;
  // displayedScene preserves the last DRIVE stop until the next lever.
  const phase =
    s.mode === "bonus" ? "payout" : !s.left && s.resultBet ? "finish" : "drive";
  const { total, value, gains } = s.legend;
  const gain =
    !s.spin &&
    !s.bonusNotice &&
    !s.bonusResult &&
    !s.resultNotice &&
    !s.verdict &&
    gains
      ? value
      : 0;
  return {
    phase,
    total,
    gain,
  } as const;
}

export type DriveFrame = NonNullable<ReturnType<typeof driveFrame>>;

// Called after the game accepts a reel stop.
export function driveStopCut(s: GameState) {
  if (s.mode !== "legend" || s.spin?.stopped.length !== 1) return undefined;
  const tier = awardAmountTier(s.spin.value ?? 0);
  if (tier === "large")
    return { color: "rainbow", sound: "overlayResultRainbowA" } as const;
  if (tier === "medium") return { color: "red", sound: "hotCut" } as const;
  return undefined;
}

export type DriveCut = NonNullable<ReturnType<typeof driveStopCut>>;
