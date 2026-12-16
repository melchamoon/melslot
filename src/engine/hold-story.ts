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

export function announcedVictory(hold: Hold | null | undefined) {
  return hold?.vMissed ? undefined : hold?.guaranteed;
}

function closingWin(s: GameState) {
  const outcome = s.spin?.rush;
  return !!outcome?.right;
}

// The reel order does not choose the cut. The first stop only unveils
// the composition selected on the closing lever, including a late win.
export function finalCut(s: GameState): FinalCut {
  const h = s.hold;
  if (s.mode !== "rush" || !h?.story || h.left !== 1 || !s.spin?.rush?.final)
    return "none";
  // A rainbow frame has already confirmed the win. Its closing shows no
  // cut-in, including a preset cut or an old save.
  if (storyLevel(s) === 5) return "none";
  if (h.cut) return h.cut;
  // Existing saves and explicit lengths have no stored subcell.
  const n = h.cutRoll ?? (Math.imul(s.games + 1, 0x9e3779b1) >>> 0) % 100;
  const hit = closingWin(s);
  if (n < (hit ? 10 : 60)) return "none";
  return n < (hit ? 50 : 95) ? "normal" : "red";
}

// The fifth colour has its own turn. A closing lever holds the preceding
// colour, even for an old save whose final spin had already been drawn.
export function storyLevel(s: GameState): StoryLevel {
  const h = s.hold;
  if (!h) return 1;
  const total = h.total ?? 2;
  const beat = total - h.left + Number(!!s.spin);
  return stages[Math.max(0, Math.min(beat - 1, total - 2))];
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
  const hit = !!hold.right;
  const base = storyLength(s, hit, cell % 100);
  const total = hold.total ?? base;
  const fraction = Math.min(1 - Number.EPSILON, normalized * 10000 - cell);
  // Retain only a hundred-way ticket for the final cut, taken from
  // digits below the colour intervals. No extra game RNG is consumed.
  const cutRoll = Math.floor(fraction * 10_000_000) % 100;
  // Explicit lengths identify a local preset. Never redraw it.
  // A V always climbs to the rainbow, and its drama stays fixed.
  const lights =
    hold.total || hold.peak
      ? {}
      : hold.guaranteed
        ? { peak: 5 as const }
        : storyLights(s, base, hit, fraction);
  return paceStory({
    ...hold,
    ...lights,
    ...(!hold.total && !hold.cut ? { cutRoll } : {}),
    total,
    left: hold.total ? hold.left : total,
    story: hold.guaranteed
      ? "unison"
      : (hold.story ?? rank(hit, Math.floor(cell / 100))),
  });
}

// One turn per colour plus a separate closing turn. Preserve completed
// wagers, including when the winning roll was the previous closing lever.
const turns = [2, 3, 4, 5, 6] as const;
const remaining = [1, ...turns] as const;
function pace(h: Hold, level: StoryLevel): Hold {
  const total = turns[level - 1];
  const done = (h.total ?? 2) - h.left;
  const left = remaining[total - done - 1];
  return { ...h, total, left };
}

export function paceStory(h: Hold): Hold {
  const won = !!h.right;
  const peak = (won && h.onWin) || h.peak;
  if (!peak || (h.total === turns[peak - 1] && h.peak === peak)) return h;
  return { ...pace(h, peak), peak };
}

// The new award belongs only to the pending spin until its third stop.
// Move the visible beat now, but keep the old peak for a discarded draw.
export function showExtension(s: GameState, next?: Hold) {
  const h = s.hold;
  if (
    h?.total &&
    h.onWin &&
    next?.total &&
    next.total > h.total &&
    next.peak === h.onWin &&
    next.right
  )
    s.hold = pace(h, h.onWin);
}

export function beforeExtension(h: Hold): Hold {
  return h.total &&
    h.peak &&
    h.peak < h.total - 1 &&
    h.onWin === h.total - 1 &&
    !h.right
    ? pace(h, h.peak)
    : h;
}

const enabled = (v: unknown) => v === true;
export function validStory(hold: Hold): boolean {
  const { total, story, left, guaranteed, middle, right } = hold;
  if (
    (right !== undefined && !validStoryRight(right)) ||
    !!middle !== !!right?.middle
  )
    return false;
  if (!total || ![2, 3, 4, 5, 6].includes(total) || !isHoldStory(story))
    return false;
  if (!Number.isInteger(left) || left < 1 || left > total) return false;
  const { peak, onWin, cut, cutRoll } = hold;
  if (peak !== undefined && !stages.includes(peak)) return false;
  const prior = beforeExtension(hold);
  if (prior !== hold) return validStory(prior);
  if (total === 6 && peak !== 5) return false;
  if (cut !== undefined && !["none", "normal", "red"].includes(cut))
    return false;
  if (
    cutRoll !== undefined &&
    (!Number.isInteger(cutRoll) || cutRoll < 0 || cutRoll >= 100)
  )
    return false;
  if (peak !== undefined && (peak < total - 1 || (peak === 5 && !right)))
    return false;
  if (onWin !== undefined && (!peak || !stages.includes(onWin) || onWin < peak))
    return false;
  if (middle !== undefined && !enabled(middle)) return false;
  if (hold.vMissed !== undefined && (!enabled(hold.vMissed) || !guaranteed))
    return false;
  if (hold.overturn !== undefined && (!enabled(hold.overturn) || right))
    return false;
  return (
    guaranteed === undefined ||
    (enabled(guaranteed) && !!right && story === "unison")
  );
}
