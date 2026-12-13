import { storyLength, storyLights, stages } from "./story-lights.ts";
import { validStoryRight } from "./judge-right.ts";
import type {
  FinalCut,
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

function closingWin(s: GameState) {
  const outcome = s.spin?.rush;
  return !!(outcome?.right || outcome?.event);
}

// The reel order does not choose the cut. The first stop only unveils
// the composition selected on the closing lever, including a late win.
export function finalCut(s: GameState): FinalCut {
  const h = s.hold;
  if (s.mode !== "rush" || !h?.story || h.left !== 1 || !s.spin?.rush?.final)
    return "none";
  if (h.cut) return h.cut;
  // Existing saves and explicit lengths have no stored subcell.
  const n = h.cutRoll ?? (Math.imul(s.games + 1, 0x9e3779b1) >>> 0) % 100;
  const hit = closingWin(s);
  if (n < (hit ? 10 : 60)) return "none";
  return n < (hit ? 50 : 95) ? "normal" : "red";
}

// The closing lever includes its own upgrade roll. The previous beat
// remains on the LCD between the penultimate stop and that lever.
export function storyLevel(s: GameState): StoryLevel {
  const hold = s.hold;
  if (!hold) return 1;
  const total = hold.total ?? 2;
  const beat = total - hold.left + Number(!!s.spin);
  if (beat < total) return stages[Math.max(0, beat - 1)];
  const won = closingWin(s);
  const peak = (won && hold.onWin) || hold.peak;
  return peak && (peak !== 5 || won) ? peak : stages[total - 2];
}

function rank(hit: boolean, n: number): HoldStory {
  if (n < (hit ? 12 : 65)) return "count";
  return n < (hit ? 45 : 95) ? "answer" : "unison";
}

// Use the residual position inside the hit or miss interval of the original
// conversion roll. Each of 100 x 100 cells has equal conditional probability.
// Direct presets and middle cherries have no conversion roll. Mix the game
// index for their presentation, never asking the reward RNG for a new draw.
export function withStory(s: GameState, hold: Hold, residual?: number): Hold {
  const seed = Math.imul(s.games + 1, 0x9e3779b1) >>> 0;
  const normalized = residual ?? seed / 2 ** 32;
  const cell = Math.min(9999, Math.floor(normalized * 10000));
  const hit = !!(hold.prize || hold.right);
  const total = hold.total ?? storyLength(hit, cell % 100);
  const fraction = Math.min(1 - Number.EPSILON, normalized * 10000 - cell);
  // Retain only a hundred-way ticket for the final cut, taken from
  // digits below the colour intervals. No extra game RNG is consumed.
  const cutRoll = Math.floor(fraction * 10_000_000) % 100;
  // Explicit lengths identify a preset or a migrated save. Never redraw it.
  const lights =
    hold.total || hold.peak
      ? {}
      : hold.guaranteed
        ? { peak: 5 as const }
        : storyLights(s, total, hit, fraction);
  return {
    ...hold,
    ...lights,
    ...(!hold.total && !hold.cut ? { cutRoll } : {}),
    total,
    left: hold.total ? hold.left : total,
    story: hold.guaranteed
      ? "unison"
      : (hold.story ?? rank(hit, Math.floor(cell / 100))),
  };
}

const enabled = (v: unknown) => v === true;
export function validStory(hold: Hold) {
  const { total, story, left, guaranteed, middle, prize, right, pending } =
    hold;
  if (pending !== undefined) {
    if (
      !enabled(pending) ||
      !total ||
      prize !== "" ||
      (right !== undefined && !validStoryRight(right)) ||
      !!middle !== !!right?.middle
    )
      return false;
  } else if (right !== undefined) return false;
  if (!Number.isInteger(left) || left < 1 || left > (total ?? 2)) return false;
  if (total === undefined)
    return (
      hold.peak === undefined &&
      hold.onWin === undefined &&
      hold.cut === undefined &&
      hold.cutRoll === undefined &&
      story === undefined &&
      guaranteed === undefined &&
      middle === undefined
    );
  if (![2, 3, 4, 5].includes(total) || !isHoldStory(story)) return false;
  const { peak, onWin, cut, cutRoll } = hold;
  if (cut !== undefined && !["none", "normal", "red"].includes(cut))
    return false;
  if (
    cutRoll !== undefined &&
    (!Number.isInteger(cutRoll) || cutRoll < 0 || cutRoll >= 100)
  )
    return false;
  if (
    peak !== undefined &&
    (!stages.includes(peak) ||
      peak < total - 1 ||
      (peak === 5 && !prize && !right))
  )
    return false;
  if (onWin !== undefined && (!peak || !stages.includes(onWin) || onWin < peak))
    return false;
  if (
    middle !== undefined &&
    (!enabled(middle) || (!right && (!prize || prize === "bonus")))
  )
    return false;
  return (
    guaranteed === undefined ||
    (enabled(guaranteed) && !!(prize || right) && story === "unison")
  );
}
