import { improveRight, rightFor, blueRate, doubleRate } from "./judge-right.ts";
import { withStory } from "./hold-story.ts";
import type {
  Role,
  Hold,
  Bonus,
  Random,
  RushDraw,
  GameState,
} from "./types.ts";

// Temporary skills survive a failed phrase. The instrument and the final
// section impose a floor, so resetting temporary skills never dims them.
export const parts = ["リプレイ", "チェリー", "スイカ", "弱セッション目"];
export function baseSkills() {
  return [0, 0, 0, 0];
}
export function level(s: GameState, i: number) {
  if (
    (i === 1 && (s.track === "drum" || s.upper)) ||
    (i === 2 && (s.track === "guitar" || s.upper))
  )
    return 2;
  return Math.max(s.skills[i], s.phase === "st" ? 1 : 0);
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

// The thresholds are cumulative against one roll. A conversion can be
// empty, but a winning roll outside HOLD always starts a conversion.
const conversion = {
  replay: { part: 0, win: [0.1, 0.25, 1], display: 0.4 },
  cherry: { part: 1, win: [0.4, 0.5, 1], display: 1 },
  melon: { part: 2, win: [0.4, 0.5, 1], display: 1 },
  chance: { part: 3, win: [0.2, 0.3, 1], display: 0.7 },
  strong: { part: 3, win: [1, 1, 1], display: 1 },
};
type Trigger = keyof typeof conversion;
function isTrigger(role: Role): role is Trigger {
  return Object.hasOwn(conversion, role);
}
const previous = { 2: 1, 3: 2, 4: 3, 5: 4 } as const;
// Preserve the type already drawn in an older save or a direct preset.
function legacyFollow(
  s: GameState,
  hold: Hold,
  role: Role,
  rng: Random,
): RushDraw {
  const { left, prize } = hold;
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
  const up = result !== prize;
  return left === 1
    ? { event: result, final: true, up }
    : {
        hold: {
          ...hold,
          left: previous[left],
          prize: result,
          ...(middle ? { middle: true } : {}),
        },
        up,
      };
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
  const up = right !== hold.right;
  if (hold.left === 1) return { final: true, up, ...(right ? { right } : {}) };
  return {
    hold: {
      ...hold,
      left: previous[hold.left],
      ...(right ? { right } : {}),
      ...(right?.middle ? { middle: true } : {}),
    },
    up,
  };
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
  const { part, win, display } = conversion[role];
  const lv = level(s, part);
  const roll = rng();
  const chance = win[lv];
  // Only the encore has a dedicated entry rate. All three sections use
  // the same winning interval and keep their own skill floor.
  const enter =
    s.phase === "st"
      ? chance === 1
        ? 1
        : role === "replay"
          ? 0.5
          : 0.8
      : lv
        ? 1
        : display;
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
  if (!draw?.hold) {
    if (draw?.final && !draw.event) s.message = "次のフレーズへ";
    return false;
  }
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
  return withStory(s, {
    ...hold,
    total: 2,
    ...(guaranteed ? { guaranteed: true } : {}),
  });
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
  if (!next) return;
  if (!next.total) {
    // The in-flight draw may have changed the prize. Only copy its presentation.
    const first = s.hold ?? legacyStory(s, next, s.spin?.role);
    next.total = 2;
    next.story = first.story;
    if (first.guaranteed) next.guaranteed = true;
  }
  if (!s.hold && next.left !== next.total) throw Error("invalid ST entry");
  if (
    s.hold &&
    (next.total !== s.hold.total ||
      next.left !== s.hold.left - 1 ||
      next.story !== s.hold.story ||
      (s.hold.middle && !next.middle) ||
      next.guaranteed !== s.hold.guaranteed)
  )
    throw Error("inconsistent ST progress");
}
