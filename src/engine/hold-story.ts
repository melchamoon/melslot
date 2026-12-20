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

// Each charge advances one colour from blue. The last game is the attack.
export function chargePeak(total: number) {
  return stages[total - 2];
}

export function revivalMove(
  peak: StoryLevel | undefined,
  story: HoldStory,
  track: GameState["track"],
): Technique {
  if (peak === 4) return 9;
  return story === "count" || (story === "unison" && track === "guitar")
    ? 8
    : 7;
}

export function moveRim(h: Hold) {
  if (h.move === 9) return 5;
  const total = h.total ?? 2;
  if (!h.pursuit) return chargePeak(total);
  // A revival carries the first move's colour, independent of its own length.
  return !h.peak || h.peak === 1 ? 3 : 4;
}

export function storyLevel(s: GameState): StoryLevel {
  const h = s.hold;
  if (!h?.total) return 1;
  // The third stop decrements left and clears spin, keeping the same turn.
  const turn = h.total - h.left + Number(!!s.spin);
  if (turn >= h.total - 1) return chargePeak(h.total);
  return turn < 2 ? 1 : 3;
}

export function withStory(s: GameState, hold: Hold, residual?: number): Hold {
  const seed = residual ?? (Math.imul(s.games + 1, 0x9e3779b1) >>> 0) / 2 ** 32;
  const plan = chargePlan(s, !!hold.right, seed);
  const peak = hold.peak ?? 4;
  const requested =
    hold.total ?? (hold.peak === 4 ? 4 : hold.peak === 3 ? 3 : plan.total);
  const total = peak === 1 ? 2 : peak === 3 && requested === 4 ? 3 : requested;
  if (
    residual !== undefined &&
    !hold.guaranteed &&
    plan.route < revivalRates(s).win[total - 2]
  )
    hold = { ...hold, revival: "win" };
  const move = hold.guaranteed ? 6 : (hold.move ?? plan.move);
  return {
    ...hold,
    peak: chargePeak(total),
    total,
    left:
      hold.total && hold.left < hold.total && hold.left < total
        ? hold.left
        : total,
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
    hold.chargeCut !== undefined &&
    (pursuit || !["none", "white", "red"].includes(hold.chargeCut))
  )
    return false;
  if (
    hold.cutIn !== undefined &&
    (pursuit || !["none", "normal", "red"].includes(hold.cutIn))
  )
    return false;
  if (peak !== undefined && !stages.includes(peak)) return false;
  if (move !== undefined && (!isMove(move) || performer(move) !== story))
    return false;
  if (move === 9 && !right) return false;
  if (
    pursuit !== undefined &&
    (!enabled(pursuit) || left !== 1 || total !== 2 || guaranteed || revival)
  )
    return false;
  if (revival !== undefined && (guaranteed || revival !== "win")) return false;
  if (middle !== undefined && !enabled(middle)) return false;
  if (hold.vMissed !== undefined && (!enabled(hold.vMissed) || !guaranteed))
    return false;
  if (pursuit && (!move || !right || (move === 9) !== (peak === 4)))
    return false;
  if (move === 9 && !pursuit) return false;
  return (
    guaranteed === undefined ||
    (enabled(guaranteed) && !!right && story === "unison")
  );
}
