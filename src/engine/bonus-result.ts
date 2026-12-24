import { isBonus, roles } from "./rules.ts";
import type { BonusNotice, BonusResult, GameState, Spin } from "./types.ts";
import { checkedAward, isBonusNotice } from "./verdict.ts";

type Zone = Pick<GameState, "mode" | "bonusType">;
const mostPaid = Math.max(...Object.values(roles).map(([, pay]) => pay));

function bonusKind({ mode, bonusType }: Zone) {
  if (mode === "legend") return "legend";
  if (
    mode === "bonus" &&
    (bonusType === "opening" || bonusType === "legend" || isBonus(bonusType))
  )
    return bonusType;
  return null;
}

export type Banner = Pick<BonusNotice, "kind" | "clip">;

// Red sevens enter payout on their next spin. Blue plays for its amount first.
export function openingAward(s: GameState): Banner | null {
  const kind =
    s.judge?.step === "seven" && s.judge.kind !== "blue"
      ? s.judge.kind
      : s.amountResult?.kind;
  return kind ? { kind, clip: kind } : s.bonusNotice;
}

// Remember the lever that begins to pay the award on screen before it.
export function markOpening(s: GameState, award: Banner | null) {
  if (
    s.spin &&
    award &&
    award.kind !== "legend" &&
    s.mode === "bonus" &&
    s.bonusType === award.kind &&
    !s.spin.verdict &&
    !s.bonusResult &&
    !s.bonusNotice &&
    !s.judge &&
    !s.amount
  )
    s.spin.opens = true;
}

// Count the plays inside the bonus, not the one that awarded it. Keep
// the actual announcement (e.g. a blue bonus with a premium intro).
export function activeBonus(s: GameState): BonusResult | null {
  const kind = bonusKind(s);
  if (!kind) return null;
  if (s.bonusProgress?.kind === kind) return s.bonusProgress;
  const clip =
    s.bonusNotice?.kind === kind
      ? s.bonusNotice.clip
      : kind === "opening"
        ? "live"
        : kind;
  return { kind, clip, paid: 0, games: 0 };
}

export function settleBonus(
  s: GameState,
  spin: Spin,
  current: BonusResult | null,
) {
  const prior = s.bonusProgress;
  s.bonusProgress = null;
  if (current) {
    // Missed symbols and a wrong stop order reduce actual pay, not the
    // nominal amount which advances the bonus or its entry threshold.
    current.games++;
    current.paid += s.pay;
    if (!isBonusNotice(s.verdict) && bonusKind(s) === current.kind) {
      s.bonusProgress = current;
      return;
    }
    s.bonusResult = current;
  } else if (
    prior &&
    prior.games > 0 &&
    spin.sessionOrigin &&
    bonusKind(spin.sessionOrigin) === prior.kind
  ) {
    // A direct debug CZ starts on the lever. Its first play is not paid
    // by the interrupted bonus, which may already have a real balance.
    s.bonusResult = prior;
  }
  if (s.bonusResult || (spin.sessionOrigin && !current)) s.bonusNotice = null;
  if (s.bonusResult) s.resultNotice = null;
}

function readResult(s: GameState, raw: BonusResult | null) {
  if (
    !raw ||
    typeof raw.kind !== "string" ||
    typeof raw.clip !== "string" ||
    !Number.isSafeInteger(raw.games) ||
    raw.games < 1 ||
    raw.games > s.games ||
    !Number.isSafeInteger(raw.paid) ||
    raw.paid < 0 ||
    raw.paid > s.totalOut ||
    raw.paid > raw.games * mostPaid
  )
    return null;
  const win = checkedAward(raw.kind, raw.clip);
  if (!isBonusNotice(win) || win.kind === "judge") return null;
  const value: BonusResult = {
    kind: win.kind,
    clip: win.clip,
    games: raw.games,
    paid: raw.paid,
  };
  return value;
}

export function restoreBonus(s: GameState, saved: GameState) {
  const kind = bonusKind(s.spin?.sessionOrigin ?? s);
  const progress = readResult(s, s.bonusProgress);
  s.bonusProgress = progress?.kind === kind ? progress : null;
  // A completed bonus can coincide with a new pending award. Never
  // infer a result from the current balance, mode or last movie.
  s.bonusResult = saved.spin ? null : readResult(s, s.bonusResult);
  const judging = s.judge?.step === "win" && s.bonusNotice?.kind === "judge";
  if (s.bonusResult || (!judging && s.bonusNotice?.kind !== kind))
    s.bonusNotice = null;
  if (s.bonusResult || s.bonusNotice) s.resultNotice = null;
}
