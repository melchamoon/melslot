import { validStoryRight } from "./judge-right.ts";
import type { GameState, Hold, HoldStory } from "./types.ts";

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

function rank(hit: boolean, n: number): HoldStory {
  if (n < (hit ? 12 : 65)) return "count";
  return n < (hit ? 45 : 95) ? "answer" : "unison";
}
function turns(hit: boolean, n: number) {
  if (n < (hit ? 18 : 50)) return 2;
  if (n < (hit ? 43 : 80)) return 3;
  return n < (hit ? 73 : 95) ? 4 : 5;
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
  const total = hold.total ?? turns(hit, cell % 100);
  return {
    ...hold,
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
      story === undefined && guaranteed === undefined && middle === undefined
    );
  if (![2, 3, 4, 5].includes(total) || !isHoldStory(story)) return false;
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
