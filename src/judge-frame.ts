import type { GameState, JudgeKind } from "./engine/types.ts";
import { bonusCaption } from "./bonus-caption.ts";
import { blueLimit } from "./engine/bonus-amount.ts";

export interface JudgeFrame {
  step: "live" | "ready" | "align" | "seven" | "amount" | "result";
  stops?: number;
  kind?: JudgeKind;
  title: string;
  cue: string;
  value?: number;
  hits?: number[];
  last?: number;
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
        cue: "リールを止めろ！",
        stops: s.spin?.stopped.length ?? 0,
      };
    if (judge.step === "ready")
      return { title, step: "ready", cue: "レバーONで抽選！", stops: 3 };
    if ((turning && !landed) || !judge.kind)
      return { title, step: "align", cue: "揃うのは…！？", stops: 3 };
    const kind = judge.kind;
    return {
      step: "seven",
      kind,
      title: bonusCaption(kind),
      cue:
        kind === "bonus"
          ? s.left + "枚　レバーONで開始！"
          : kind === "double"
            ? "次はPUSHで枚数決定！"
            : "次はレバーと停止で上乗せ！",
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
  if (kind === "double") return { ...basic, cue: "連打・長押し" };
  const hits = amount.hits.slice(0, amount.step);
  const prior = value - hits.reduce((total, n) => total + n, 0);
  return {
    ...basic,
    cue:
      amount.step === 4 && value >= blueLimit
        ? "次G、押し順ベル以外の小役で継続！"
        : prior >= blueLimit
          ? "押し順ベル以外の小役で継続！"
          : "レバーと停止で上乗せ！",
    hits,
  };
}
