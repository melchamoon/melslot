import { isBonus, roles } from "./rules.ts";
import type { BonusResult, GameState, Spin } from "./types.ts";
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

function readResult(s: GameState, raw: BonusResult | null, running = false) {
  if (
    !raw ||
    typeof raw.kind !== "string" ||
    typeof raw.clip !== "string" ||
    !Number.isSafeInteger(raw.games) ||
    raw.games < (running && raw.partial === true ? 0 : 1) ||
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
  if (raw.partial === true) value.partial = true;
  return value;
}

export function restoreBonus(s: GameState, saved: GameState) {
  const kind = bonusKind(s.spin?.sessionOrigin ?? s);
  const progress = readResult(s, s.bonusProgress, true);
  s.bonusProgress = progress?.kind === kind ? progress : null;
  // A completed bonus can coincide with a new pending award. Never
  // infer a result from the current balance, mode or last movie.
  s.bonusResult = saved.spin ? null : readResult(s, s.bonusResult);
  const judging = s.judge?.step === "win" && s.bonusNotice?.kind === "judge";
  if (s.bonusResult || (!judging && s.bonusNotice?.kind !== kind))
    s.bonusNotice = null;
  if (s.bonusResult || s.bonusNotice) s.resultNotice = null;
  if (
    !Object.hasOwn(saved, "bonusProgress") &&
    kind &&
    !s.bonusNotice &&
    !isBonusNotice(s.verdict)
  ) {
    // Older versions kept aggregate payouts only. Mark the first saved
    // subtotal explicitly rather than presenting it as the whole bonus.
    const previous = activeBonus(s);
    if (previous) s.bonusProgress = { ...previous, partial: true };
  }
}
