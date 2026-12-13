import { amounts } from "./rules.ts";
import type { GameState } from "./types.ts";

// Old transfers can contain either a one-shot direct award or the
// separate, paid W round used by the first version of LIVE JUDGE.
function oldDouble(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && "kind" in v && v.kind === "double";
}
function validTarget(n: unknown): n is number {
  return typeof n === "number" && Number.isInteger(n) && n >= 200 && n <= 350;
}
function oldAttack(v: unknown) {
  if (!oldDouble(v)) return false;
  if (
    v.step !== 0 ||
    !Array.isArray(v.notes) ||
    v.notes.length !== 1 ||
    ![200, 250, 300, 500].includes(v.notes[0])
  )
    throw Error("invalid legacy attack");
  return true;
}

export function restoreDouble(s: GameState) {
  if (s.spin && oldAttack(s.spin.attack)) {
    if (s.spin.event !== "double") throw Error("invalid double draw");
    s.spin.attack = null;
  }
  if (s.mode !== "bonus" || s.bonusType !== "double") return;
  if (s.judge?.step === "seven" && s.left === 0) {
    s.left = amounts.double;
    return;
  }
  const amount: unknown = s.amount;
  const result: unknown = s.amountResult;
  if (oldDouble(amount) || oldDouble(result)) {
    if (s.spin || s.judge || s.attack || (s.amount && s.amountResult))
      throw Error("invalid double state");
    if (oldDouble(amount)) {
      if (
        s.left ||
        !validTarget(amount.target) ||
        (amount.minimum !== 100 && amount.minimum !== 350) ||
        amount.target < amount.minimum ||
        typeof amount.value !== "number" ||
        amount.value < 0 ||
        amount.value >= amount.target ||
        amount.value % 10 !== 0
      )
        throw Error("invalid double amount");
    } else if (
      !validTarget(s.left) ||
      s.left !== s.amountResult?.value ||
      s.amountResult.last !== undefined
    )
      throw Error("invalid double result");
    s.amount = s.amountResult = null;
    s.left = amounts.double;
    // The old lever already counted a round and its wager. Preserve the
    // historical counters and honour an existing BET or replay on resume.
    if (!s.bet) s.replay = true;
    return;
  }
  const pending = oldAttack(s.attack);
  if (pending) s.attack = null;
  // Do not reinstate a balance on a partially paid or interrupted award.
  // The separately named extra track also uses bonusType "double".
  if (
    !s.bonusProgress &&
    (pending ||
      (s.left > amounts.double &&
        ((s.verdict?.won && s.verdict.clip === "double") ||
          s.bonusNotice?.clip === "double")))
  ) {
    s.left = amounts.double;
    if (s.message.startsWith("合計 ")) s.message = "";
  }
}
