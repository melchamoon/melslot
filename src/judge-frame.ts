import type { GameState, JudgeKind } from "./engine/types.ts";
import { bonusCaption } from "./bonus-caption.ts";

export interface JudgeFrame {
  step: "live" | "ready" | "align" | "seven" | "amount" | "result";
  stops?: number;
  kind?: JudgeKind;
  title: string;
  value?: number;
  gain?: number;
  sky?: "day" | "sunset" | "night";
}

export function sameJudgeFrame(
  a: JudgeFrame | undefined,
  b: JudgeFrame | undefined,
) {
  return (
    a === b ||
    (!!a &&
      !!b &&
      a.step === b.step &&
      a.stops === b.stops &&
      a.kind === b.kind &&
      a.title === b.title &&
      a.value === b.value &&
      a.gain === b.gain &&
      a.sky === b.sky)
  );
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
        stops: s.spin?.stopped.length ?? 0,
      };
    if (judge.step === "ready") return { title, step: "ready", stops: 3 };
    if ((turning && !landed) || !judge.kind)
      return { title, step: "align", stops: 3 };
    const kind = judge.kind;
    return {
      step: "seven",
      kind,
      title: bonusCaption(kind),
    };
  }
  if (amountResult) {
    const { kind, value } = amountResult;
    return {
      step: "result",
      kind,
      title: bonusCaption(kind),
      value,
      sky: "day",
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
    stops,
    sky,
    gain: !s.spin ? amount.gain : undefined,
  };
}
