import type { GameState, JudgeKind } from "./engine/types.ts";
import { blueGuarantee } from "./engine/bonus-amount.ts";
import { bonusCaption } from "./bonus-caption.ts";

export interface JudgeFrame {
  step: "live" | "ready" | "align" | "seven" | "amount" | "result";
  stops?: number;
  kind?: JudgeKind;
  title: string;
  cue: string;
  value?: number;
  hits?: number[];
  last?: number;
  remaining?: number;
}

// Only return the public part of the draw. Restoring the game or tapping
// a menu never advances it, and a long reversal cannot reveal the type.
export function judgeFrame(
  s: GameState,
  turning: boolean,
  landed: boolean,
): JudgeFrame | undefined {
  if (s.bonusNotice || s.resultNotice || s.bonusResult) return undefined;
  const { judge, amount, amountResult } = s;
  if (judge) {
    if (judge.step === "win") return undefined;
    const title = bonusCaption("judge");
    if (judge.step === "live")
      return {
        title,
        step: "live",
        cue: "",
        stops: s.spin?.stopped.length ?? 0,
      };
    if (judge.step === "ready")
      return { title, step: "ready", cue: "", stops: 3 };
    if ((turning && !landed) || !judge.kind)
      return { title, step: "align", cue: "", stops: 3 };
    const kind = judge.kind;
    return {
      step: "seven",
      kind,
      title: bonusCaption(kind),
      cue: "",
    };
  }
  if (amountResult) {
    const { kind, value, last } = amountResult;
    return {
      step: "result",
      kind,
      title: bonusCaption(kind),
      cue: "枚数決定！",
      value,
      last,
    };
  }
  if (!amount) return undefined;
  const { kind, value } = amount;
  const basic = {
    kind,
    value,
    title: bonusCaption(kind),
    step: "amount",
  } as const;
  if ("games" in amount) {
    return {
      ...basic,
      cue: "",
      stops: s.spin?.stopped.length ?? 3,
      remaining: Math.max(0, blueGuarantee - amount.games),
      hits: !s.spin && amount.gain ? [amount.gain] : [],
    };
  }
  return { ...basic, cue: "", hits: amount.hits.slice(0, amount.step) };
}
