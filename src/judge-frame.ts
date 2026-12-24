import type { GameState, JudgeKind } from "./engine/types.ts";
import { bonusCaption } from "./bonus-caption.ts";

export interface JudgeFrame {
  step: "ready" | "align" | "seven";
  kind?: JudgeKind;
  title: string;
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
      a.kind === b.kind &&
      a.title === b.title)
  );
}

// Only return what the current lever may reveal. After the blue sevens the
// SKY stage takes over the glass.
export function judgeFrame(
  s: GameState,
  turning: boolean,
  landed: boolean,
): JudgeFrame | undefined {
  if (s.bonusNotice || s.resultNotice || s.bonusResult) return undefined;
  const { judge } = s;
  if (!judge || judge.step === "win") return undefined;
  const title = bonusCaption("judge");
  if (judge.step === "ready") return { title, step: "ready" };
  if ((turning && !landed) || !judge.kind) return { title, step: "align" };
  const kind = judge.kind;
  return {
    step: "seven",
    kind,
    title: bonusCaption(kind),
  };
}
