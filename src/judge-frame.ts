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
  sky?: "day" | "sunset" | "night";
}

// Only return what the current stop may reveal. A SKY chance cue can change
// the background before the third stop, but exposes no award amount.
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
    const frame = { kind, title: bonusCaption(kind), cue: "", value };
    if (!s.resultBet)
      return {
        ...frame,
        step: "amount",
        value: value - (last ?? 0),
        ...(last === 0 ? { stops: 3, remaining: 0, sky: "day" as const } : {}),
      };
    return {
      ...frame,
      step: "result",
      last,
      sky: last === 0 ? "day" : undefined,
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
    const stops = s.spin?.stopped.length ?? 3;
    // Alternate the timing of the 100–199 medal cue by round. Restoring a
    // stopped reel keeps the same sky without consuming another draw.
    const eveningStop = (amount.games - (s.spin ? 0 : 1)) % 2 === 0 ? 1 : 2;
    const sky =
      amount.gain >= 200 && stops >= 2
        ? "night"
        : amount.gain >= 100 && stops >= (amount.gain >= 200 ? 1 : eveningStop)
          ? "sunset"
          : "day";
    return {
      ...basic,
      cue: "",
      stops,
      sky,
      remaining: Math.max(0, blueGuarantee - amount.games),
      hits: !s.spin && amount.gain ? [amount.gain] : [],
    };
  }
  return { ...basic, cue: "", hits: amount.hits.slice(0, amount.step) };
}
