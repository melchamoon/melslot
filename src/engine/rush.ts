import { lengths } from "./parody-lengths.ts";
import { isTrigger, chances } from "./st-trigger.ts";
export { level } from "./st-trigger.ts";
import { improveRight, rightFor } from "./judge-right.ts";
import { withStory } from "./hold-story.ts";
import type {
  Role,
  Hold,
  Random,
  Rematch,
  RushDraw,
  GameState,
} from "./types.ts";

export const rushGames = { intro: 20, main: 50, st: 10 } as const;
export { baseStLamps, parts } from "./st-lamps.ts";
const previous = { 2: 1, 3: 2, 4: 3 } as const;

function progress(hold: Hold, up: boolean): RushDraw {
  if (hold.left === 1)
    return { final: true, up, ...(hold.right ? { right: hold.right } : {}) };
  return { hold: { ...hold, left: previous[hold.left] }, up };
}
function follow(s: GameState, hold: Hold, role: Role, rng: Random): RushDraw {
  let right = hold.right;
  if (role === "middleCherry") {
    right = { ...right, floor: "double", middle: true };
  } else if (isTrigger(role)) {
    if (!right) {
      if (rng() < chances(s, role).chance) right = rightFor(s);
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
// No presentation draw on the failure lever. Only a previously secured win revives.
function rematchDraw(s: GameState, r: Rematch, role: Role, rng: Random) {
  const draw = follow(
    s,
    { left: 1, part: r.part, story: r.story, right: r.right },
    role,
    rng,
  );
  if (r.right) draw.pursuit = true;
  return draw;
}
export function rushDraw(
  s: GameState,
  role: Role,
  rng: Random,
): RushDraw | null {
  if (s.rematch) return rematchDraw(s, s.rematch, role, rng);
  if (s.hold) return follow(s, s.hold, role, rng);
  if (role === "middleCherry")
    return {
      hold: withStory(s, {
        left: 2,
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
  const hold: Hold = { left: 2, part };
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

export function validateStory(s: GameState) {
  const spin = s.spin;
  const draw = spin?.rush;
  const next = draw?.hold;
  if (s.rematch && (s.hold || s.mode !== "rush" || next || spin?.event))
    throw Error("invalid story rematch");
  if (
    draw?.right &&
    (!(s.rematch || s.hold?.left === 1) || !draw.final || spin?.event)
  )
    throw Error("invalid story award");
  if ((s.hold || s.rematch) && draw) {
    const prior = s.hold?.right ?? s.rematch?.right;
    const right = draw.right ?? next?.right;
    if (
      (s.hold && s.hold.left > 1 && (!next || draw.final || spin?.event)) ||
      ((s.rematch || s.hold?.left === 1) && (!draw.final || spin?.event)) ||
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
    [s.hold?.right, s.rematch?.right, draw?.right, next?.right].some(
      (right) => right?.floor === "bonus",
    )
  )
    throw Error("lost double award");
  if (s.mode !== "rush") {
    if (s.hold || next) throw Error("story outside ST");
    return;
  }
  const h = s.hold;
  if (
    draw?.pursuit !== undefined &&
    (!s.rematch || !draw.final || !Object.is(draw.pursuit, true))
  )
    throw Error("invalid pursuit");
  if (s.rematch && draw && !!draw.pursuit !== !!s.rematch.right)
    throw Error("invalid revival");
  if (next && !h && (next.left !== next.total || next.vMissed))
    throw Error("invalid ST entry");
  if (
    next &&
    h &&
    (next.total !== h.total ||
      next.left !==
        h.left -
          Number(
            !(
              s.parody?.route === "st" &&
              lengths.shinken - s.parody.turn >= h.left
            ),
          ) ||
      next.story !== h.story ||
      next.peak !== h.peak ||
      next.cutIn !== h.cutIn ||
      next.move !== h.move ||
      next.pursuit !== h.pursuit ||
      next.revival !== h.revival ||
      (h.middle && !next.middle) ||
      next.vMissed !== h.vMissed ||
      next.guaranteed !== h.guaranteed)
  )
    throw Error("inconsistent ST progress");
}
