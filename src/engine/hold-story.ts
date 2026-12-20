import { storyRates } from "./st-trigger.ts";
import { stages, chargePlan, revivalRates } from "./story-lights.ts";
import { validStoryRight } from "./judge-right.ts";
import type {
  Technique,
  GameState,
  Hold,
  HoldStory,
  StoryLevel,
} from "./types.ts";

export function isHoldStory(value: unknown): value is HoldStory {
  return value === "count" || value === "answer" || value === "unison";
}

export function enteringStory(s: GameState) {
  const { hold } = s;
  if (
    !s.spin &&
    !s.verdict &&
    s.mode === "rush" &&
    hold &&
    hold.left === hold.total
  )
    return hold.story;
  return undefined;
}

export function announcedVictory(hold: Hold | null | undefined) {
  return hold?.vMissed ? undefined : hold?.guaranteed;
}

export const defaultMove = { count: 1, answer: 2, unison: 3 } as const;
export const moves = [
  "轟音ドラムラッシュ",
  "閃光ギターソロ",
  "クロスセッション",
  "雷鳴ツーバス",
  "紅蓮ストローク",
  "ツインインパクト",
  "流星スティック",
  "天空ハーモニクス",
  "アルティメットユニゾン",
] as const;

export function isMove(value: unknown): value is Technique {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= moves.length
  );
}
export function performer(move: Technique): HoldStory {
  return (["count", "answer", "unison"] as const)[(move - 1) % 3];
}

// A short charge cannot reach red, including when restoring a saved plan.
function chargePeak(peak: StoryLevel, total: number) {
  return peak === 4 && total < 4 ? 3 : peak;
}

export function storyLevel(s: GameState): StoryLevel {
  const h = s.hold;
  if (!h?.total) return 1;
  // The third stop decrements left and clears spin, keeping the same turn.
  const turn = h.total - h.left + Number(!!s.spin);
  const peak = chargePeak(h.peak ?? stages[h.total - 2], h.total);
  if (turn >= h.total - 1) return peak;
  if (turn < 2 || peak <= 2) return 1;
  return peak === 3 ? 2 : 3;
}

export function withStory(s: GameState, hold: Hold, residual?: number): Hold {
  const seed = residual ?? (Math.imul(s.games + 1, 0x9e3779b1) >>> 0) / 2 ** 32;
  const plan = chargePlan(!!hold.right, seed);
  if (residual !== undefined && !hold.guaranteed) {
    const rates = revivalRates(storyRates(s));
    const onWin = plan.route < rates.win,
      onMiss = plan.route < rates.loss;
    if (onWin || onMiss)
      hold = {
        ...hold,
        revival: onWin && onMiss ? "always" : onWin ? "win" : "miss",
      };
  }
  const peak = hold.guaranteed
    ? 5
    : (hold.peak ?? (hold.revival && plan.peak === 5 ? 4 : plan.peak));
  const total = hold.total ?? (hold.peak === 4 ? 4 : plan.total);
  const move = hold.guaranteed ? 6 : (hold.move ?? plan.move);
  return {
    ...hold,
    peak: chargePeak(peak, total),
    total,
    left: hold.total ? hold.left : total,
    move,
    story: performer(move),
  };
}

const enabled = (v: unknown) => v === true;
export function validStory(hold: Hold): boolean {
  const { total, story, left, guaranteed, middle, right } = hold;
  if (
    (right !== undefined && !validStoryRight(right)) ||
    !!middle !== !!right?.middle
  )
    return false;
  if (!total || ![2, 3, 4].includes(total) || !isHoldStory(story)) return false;
  if (!Number.isInteger(left) || left < 1 || left > total) return false;
  const { peak, move, pursuit, revival } = hold;
  if (
    hold.cutIn !== undefined &&
    (pursuit || !["none", "normal", "red"].includes(hold.cutIn))
  )
    return false;
  if (peak !== undefined && !stages.includes(peak)) return false;
  if (move !== undefined && (!isMove(move) || performer(move) !== story))
    return false;
  if ((peak === 5 || move === 9) && !right) return false;
  if (
    pursuit !== undefined &&
    (!enabled(pursuit) || left !== 1 || total !== 2 || guaranteed || revival)
  )
    return false;
  if (
    revival !== undefined &&
    (guaranteed || peak === 5 || !["always", "win", "miss"].includes(revival))
  )
    return false;
  if (middle !== undefined && !enabled(middle)) return false;
  if (hold.vMissed !== undefined && (!enabled(hold.vMissed) || !guaranteed))
    return false;
  if (pursuit && !move) return false;
  if (move === 9 && !pursuit) return false;
  if (
    hold.ultimate !== undefined &&
    (!hold.right || !revival || !enabled(hold.ultimate))
  )
    return false;
  return (
    guaranteed === undefined ||
    (enabled(guaranteed) && !!right && story === "unison")
  );
}
