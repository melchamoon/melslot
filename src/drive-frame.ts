import { currentLegend } from "./engine/legend.ts";
import type { GameState } from "./engine/types.ts";

// The draw held in spin.value is private. No color, camera choice or digit
// can depend on it before the third stop settles the actual addition.
export function driveFrame(s: GameState) {
  if (!currentLegend(s) || !s.legend || s.bonusNotice?.kind === "legend")
    return undefined;
  const { total, value, gains, plus } = s.legend;
  // The last stop keeps the outgoing DRIVE scene (left=0) on the LCD.
  // DUAL BONUS takes it over on the next accepted lever.
  const phase =
    s.mode === "bonus" ? "payout" : !s.left && s.resultBet ? "finish" : "drive";
  const blocked = !!(
    s.bonusNotice ||
    s.bonusResult ||
    s.resultNotice ||
    s.verdict
  );
  const spin = s.spin;
  const gain = !spin && !blocked && gains ? value : 0;
  const tier =
    gain >= 1000
      ? "crown"
      : gain >= 500
        ? "gold"
        : gain >= 200
          ? "red"
          : gain >= 100
            ? "accent"
            : "beat";
  return {
    phase,
    lamps: phase === "drive" ? 7 - s.left : 7,
    total,
    gain,
    tier,
    extended: gain > 0 && phase === "drive" && plus,
    flare: phase === "finish" || gain >= 300,
    stops: spin?.stopped.length ?? 3,
    lane: spin?.stopped.at(-1) ?? 1,
  } as const;
}

export type DriveFrame = NonNullable<ReturnType<typeof driveFrame>>;

// beforeSettlement preserves the same ledger even as the view object
// changes on the closing beat. Another tab or a reload replaces it.
export function driveStep(s: GameState) {
  return {
    ledger: s.legend,
    gains: s.legend?.gains,
    spin: s.spin,
    stops: s.spin?.stopped.length ?? 3,
  };
}
type Step = ReturnType<typeof driveStep>;
export function driveAction(previous: Step | undefined, next: Step) {
  if (!previous || previous.ledger !== next.ledger) return undefined;
  if (!next.spin)
    return previous.spin && previous.gains !== next.gains ? "hit" : undefined;
  if (next.spin !== previous.spin)
    return next.stops === 0 ? "lever" : undefined;
  return next.stops > previous.stops ? "stop" : undefined;
}

// Dela's wide digits need extra space past 9,999. Even the largest valid
// transferred total fits without shortening it or rounding away medals.
export function driveSize(text: string, budget: number, max: number) {
  let width = 0;
  for (const ch of text) width += ch === "," ? 0.42 : 0.85;
  return Math.min(max, budget / width).toFixed(2) + "cqw";
}
