import { conversion, isTrigger, chances, level } from "./st-trigger.ts";
export { level } from "./st-trigger.ts";
import { improveRight, rightFor, blueRate, doubleRate } from "./judge-right.ts";
import {
  beforeExtension,
  paceStory,
  showExtension,
  withStory,
} from "./hold-story.ts";
import type {
  Role,
  Hold,
  Bonus,
  Random,
  RushDraw,
  GameState,
} from "./types.ts";

export const parts = ["リプレイ", "チェリー", "スイカ", "弱セッション目"];
export function baseSkills() {
  return [0, 0, 0, 0];
}
function legacyBonus(s: GameState, r: number): Exclude<Bonus, "premium"> {
  if (r < blueRate(s.setting)) return "blue";
  if (r < 0.25 + s.setting * 0.023) return "episode";
  return s.upper || s.doubleNext || r < doubleRate(s.setting)
    ? "double"
    : "bonus";
}
const upgrade = {
  bonus: "double",
  double: "episode",
  episode: "blue",
  blue: "blue",
} as const;

const previous = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5 } as const;

function progress(hold: Hold, up: boolean): RushDraw {
  const next = paceStory(hold);
  if (next.left === 1) {
    if (!next.pending) return { event: next.prize, final: true, up };
    return { final: true, up, ...(next.right ? { right: next.right } : {}) };
  }
  return { hold: { ...next, left: previous[next.left] }, up };
}
// Preserve the type already drawn in an older save or a direct preset.
function legacyFollow(
  s: GameState,
  hold: Hold,
  role: Role,
  rng: Random,
): RushDraw {
  const { prize } = hold;
  let result = prize;
  const middle = role === "middleCherry";
  if (middle) {
    if (!prize || prize === "bonus") result = "double";
  } else if (isTrigger(role)) {
    const rates = conversion[role];
    if (!prize) {
      if (rng() < rates.win[level(s, rates.part)])
        result = legacyBonus(s, rng());
    } else if (role === "strong" || rng() < (role === "replay" ? 0.095 : 0.5)) {
      result = upgrade[prize];
    }
  }
  return progress(
    { ...hold, prize: result, ...(middle ? { middle: true } : {}) },
    result !== prize,
  );
}
function follow(s: GameState, hold: Hold, role: Role, rng: Random): RushDraw {
  if (!hold.pending) return legacyFollow(s, hold, role, rng);
  let right = hold.right;
  if (role === "middleCherry") {
    right = { ...right, floor: "double", middle: true };
  } else if (isTrigger(role)) {
    const rates = conversion[role];
    if (!right) {
      if (rng() < rates.win[level(s, rates.part)]) right = rightFor(s);
    } else if (role === "strong" || rng() < (role === "replay" ? 0.095 : 0.5))
      right = improveRight(right);
  }
  return progress(
    {
      ...hold,
      ...(right ? { right } : {}),
      ...(right?.middle ? { middle: true } : {}),
    },
    right !== hold.right,
  );
}
export function rushDraw(
  s: GameState,
  role: Role,
  rng: Random,
): RushDraw | null {
  if (s.hold) return follow(s, s.hold, role, rng);
  if (role === "middleCherry")
    return {
      hold: withStory(s, {
        left: 2,
        prize: "",
        pending: true,
        right: rightFor(s, true),
        part: 1,
        middle: true,
        guaranteed: true,
      }),
    };
  if (!isTrigger(role)) return null;
  const { part, chance, enter } = chances(s, role);
  const roll = rng();
  if (roll >= enter) return null;
  const won = roll < chance;
  const hold: Hold = { left: 2, prize: "", pending: true, part };
  if (won) hold.right = rightFor(s);
  if (chance === 1) hold.guaranteed = true;
  const residual = won ? roll / chance : (roll - chance) / (enter - chance);
  return { hold: withStory(s, hold, residual) };
}

export function settleHold(s: GameState, draw: RushDraw | null) {
  s.hold = draw?.hold ?? null;
  if (!draw?.hold) return false;
  if (!draw.hold.total) s.hold = withStory(s, draw.hold);
  s.message = draw.up
    ? "アレンジ成功！"
    : draw.hold.left > 1
      ? "音をつないで！"
      : "ラスト、つなげて！";
  return true;
}

// Every legacy story had two turns. The old save did not distinguish a
// strong session mark from a weak one later in the story, so only restore
// a public V when the original trigger or its skill confirms it.
function legacyStory(s: GameState, hold: Hold, role?: Role | "") {
  const guaranteed =
    hold.prize &&
    hold.part >= 0 &&
    (level(s, hold.part) === 2 || (hold.part === 3 && role === "strong"));
  if (guaranteed)
    return { ...hold, total: 2, guaranteed: true, story: "unison" } as const;
  return withStory(s, { ...hold, total: 2 });
}

export function restoreStory(s: GameState) {
  const spin = s.spin;
  const draw = spin?.rush;
  const next = draw?.hold;
  if (
    draw?.right &&
    (!s.hold?.pending || s.hold.left !== 1 || spin?.event || spin?.attack)
  )
    throw Error("invalid story award");
  if (s.hold?.pending && draw) {
    const prior = s.hold.right;
    const right = draw.right ?? next?.right;
    if (
      (next && !next.pending) ||
      (s.hold.left > 1 &&
        (!next || draw.final || draw.event || spin?.event || spin?.attack)) ||
      (s.hold.left === 1 &&
        (!draw.final || draw.event || spin?.event || spin?.attack)) ||
      (!!prior &&
        (!right ||
          (prior.middle && !right.middle) ||
          (prior.floor === "double" && right.floor !== "double") ||
          (prior.boost ?? 0) > (right.boost ?? 0)))
    )
      throw Error("lost story award");
  }
  if (
    (s.upper || s.doubleNext) &&
    [s.hold?.right, draw?.right, next?.right].some(
      (right) => right?.floor === "bonus",
    )
  )
    throw Error("lost double award");
  if (s.mode !== "rush") {
    if (s.hold?.total || next?.total) throw Error("story outside ST");
    return;
  }
  if (s.hold && !s.hold.total)
    s.hold = legacyStory(s, s.hold, s.hold.left === 2 ? s.lastRole : "");
  if (next && !next.total) {
    // The in-flight draw may have changed the prize. Only copy its presentation.
    const first = s.hold ?? legacyStory(s, next, s.spin?.role);
    next.total = 2;
    next.story = first.story;
    if (first.guaranteed) next.guaranteed = true;
  }
  const h = s.hold;
  const extending = h && beforeExtension(h) !== h;
  if (
    (extending && (!(next?.right || next?.prize) || !draw?.up)) ||
    (next && beforeExtension(next) !== next)
  )
    throw Error("invalid ST extension");
  if (next && !h && next.left !== next.total) throw Error("invalid ST entry");
  if (
    next &&
    h &&
    (next.total !== h.total ||
      next.left !== h.left - 1 ||
      next.story !== h.story ||
      next.peak !== (extending ? h.onWin : h.peak) ||
      next.onWin !== h.onWin ||
      next.cut !== h.cut ||
      next.cutRoll !== h.cutRoll ||
      (h.middle && !next.middle) ||
      next.guaranteed !== h.guaranteed)
  )
    throw Error("inconsistent ST progress");

  // A saved closing spin already has its outcome (and possibly a legacy
  // attack). Do not undo it. Earlier beats can still play the missing colours.
  if (draw?.final) return;
  if (h && !extending) s.hold = paceStory(h);
  if (draw && next) {
    draw.hold = paceStory(next);
    showExtension(s, draw.hold);
  }
}
