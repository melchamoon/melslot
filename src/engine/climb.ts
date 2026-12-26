import { type SkillProgress } from "../skills/progress.ts";
import type { Random, Role } from "./types.ts";
import { rareRole, showHeat, sum, type Table, draw, tierOf } from "./sky.ts";

// DUAL DRIVE rides a guitar up through the sky. Ten games are certain. After
// them every small role carries on, and the first miss ends the flight. One
// lever decides its whole turn, so a reload keeps the result.
export const climbGames = 10;
export const comebackGames = 3;
/** From inside the clouds to the moon. The first game always leaves them. */
export const climbTop = 6;
/** Each of the ten games adds at least this much, 500 medals in all. */
export const leastGain = 50;
/** A game on the moon adds at least this much. */
export const leastMoonGain = 100;

export type ClimbTurn = {
  /** Medals added by the first, second and third stop. */
  gains: number[];
  /** Expectation the lever may show, 0 to 4. It may promise too little. */
  heat: number;
  /** After the third stop they break through into the next layer. */
  rise: boolean;
  /** The guitar leaves after the third stop. */
  ends: boolean;
  /** The zone only looks over. The next lever brings the two back. */
  returns: boolean;
  /** One more climb in stock, or one less. A rare role that comes while an
      older one would be spent leaves the stock as it was. */
  stock: number;
};
export type Climb = {
  /** The layer they fly in, 1 to 6. */
  stage: number;
  /** Games since they entered it. */
  stay: number;
  // Failed eligible climbs only, excluding the last turn and EXTRA.
  misses?: number;
  games: number;
  /** Climbs put aside for games that would not climb. A rare role adds one
      when its own game climbs in any case. */
  stock: number;
  /** Kept after the third stop until the next lever. */
  turn: ClimbTurn | null;
};
export const openClimb = (): Climb => ({
  stage: 1,
  stay: 0,
  games: 0,
  stock: 0,
  turn: null,
});

/** What one stop adds in every layer. Without a rare role it is 100 at most. */
const stops: readonly Table[] = [
  [
    [10, 58],
    [20, 32],
    [30, 10],
  ],
  [
    [10, 46],
    [20, 34],
    [30, 16],
    [50, 4],
  ],
  [
    [10, 28],
    [20, 34],
    [30, 24],
    [50, 12],
    [100, 2],
  ],
  [
    [10, 12],
    [20, 30],
    [30, 30],
    [50, 21],
    [100, 7],
  ],
  [
    [20, 20],
    [30, 32],
    [50, 33],
    [100, 15],
  ],
  [
    [30, 25],
    [50, 45],
    [100, 30],
  ],
];
/** What a third stop adds alone, for a small role after the ten games. */
const prizes: readonly Table[] = [
  [[50, 1]],
  [
    [50, 85],
    [100, 15],
  ],
  [
    [50, 60],
    [100, 40],
  ],
  [
    [50, 30],
    [100, 70],
  ],
  [
    [50, 10],
    [100, 90],
  ],
  [[100, 100]],
];
/** What the third stop of a rare role adds, whether they climb or not. It is
    300 at most. */
const rares: readonly Table[] = [
  [
    [50, 60],
    [100, 40],
  ],
  [
    [50, 40],
    [100, 55],
    [200, 5],
  ],
  [
    [100, 75],
    [200, 22],
    [300, 3],
  ],
  [
    [100, 50],
    [200, 38],
    [300, 12],
  ],
  [
    [200, 65],
    [300, 35],
  ],
  [
    [200, 40],
    [300, 60],
  ],
];
/** Chance of the next layer in one game, from the second layer on. The first
    game always leaves the clouds. */
const rises = [0.31, 0.29, 0.26, 0.21];
const comeback = 0.1;
/** Colours under the lever start at these numbers. Below the moon one stop has
    to reach them, on the moon the whole game. */
const promises = [50, 100, 200, 300];
const moonPromises = [150, 200, 250, 300];

export function drawClimb(
  { stage, stock, misses = 0 }: Climb,
  left: number,
  role: Role,
  rng: Random,
  levels: SkillProgress["levels"] = {},
): ClimbTurn {
  const extra = !left;
  const ends = extra && role === "miss";
  const rare = rareRole(role);
  // A climb pays nothing by itself. It opens the better table of the next
  // layer, so the flight never climbs where it may end right after.
  const open = left > 1 && stage < climbTop;
  const own =
    open &&
    (stage === 1 ||
      (levels.updraft && misses >= 2) ||
      rng() < rises[stage - 2]);
  const spent = open && !own && stock > 0;
  const certain = own || spent;
  // Where they cannot climb any more, a rare role or a climb in stock still
  // lends the table of the next layer. Both together lend no more than that.
  const lent = !open && (rare || stock > 0);
  const level = lent ? Math.min(climbTop, stage + 1) : stage;
  const top = level === climbTop;
  const rate = [30, 40, 50, 60][levels.moonBlessing ?? 0];
  const table: Table =
    stage === climbTop && levels.moonBlessing
      ? [
          [30, 25],
          [50, 75 - rate],
          [100, rate],
        ]
      : stops[level - 1];
  const stop = () => draw(rng, table);
  const first = extra ? 0 : stop();
  const second = extra ? 0 : stop();
  let third = 0;
  if (!ends) {
    if (rare) third = draw(rng, rares[level - 1]);
    else third = extra ? draw(rng, prizes[level - 1]) : stop();
    const least = top ? leastMoonGain : leastGain;
    third = Math.max(third, least - first - second);
  }
  const gains = [first, second, third];
  const rise = certain || (open && rare);
  const best = top
    ? tierOf(sum(gains), moonPromises)
    : tierOf(Math.max(...gains), promises);
  return {
    gains,
    heat: ends
      ? Number(rng() < 0.2)
      : showHeat(rng, Math.max(rise ? 2 : 0, best)),
    rise,
    ends,
    returns: ends && rng() < [comeback, 0.2, 0.35, 0.5][levels.relaunch ?? 0],
    // A rare role climbs at once. It is put aside only if they climb anyway.
    stock: Number(rare && certain) - Number(spent),
  };
}

/** Books the third stop. Returns the games to go, or 0 with `ends` set. */
export function flyOn(
  climb: Climb,
  left: number,
  levels: SkillProgress["levels"] = {},
) {
  const { turn } = climb;
  if (!turn) throw new Error("Missing DUAL DRIVE turn");
  climb.games++;
  climb.stock += turn.stock;
  climb.stay = turn.rise ? 0 : climb.stay + 1;
  if (turn.rise) {
    climb.stage++;
    delete climb.misses;
    if (climb.stage === climbTop && levels.moonLanding) left += 3;
  } else if (levels.updraft && left > 1 && climb.stage < climbTop)
    climb.misses = (climb.misses ?? 0) + 1;
  if (turn.ends) return turn.returns ? comebackGames : 0;
  return Math.max(0, left - 1);
}

const count = (value: unknown, limit: number) =>
  typeof value === "number" &&
  Number.isSafeInteger(value) &&
  value >= 0 &&
  value <= limit;
/** A saved flight keeps only numbers that the stage can show. */
export function validClimb({ stage, stay, games, stock, turn, misses }: Climb) {
  if (misses !== undefined && !count(misses, 2)) return false;
  if (!count(stage, climbTop) || !stage || turn === undefined) return false;
  if (![stay, games, stock].every((value) => count(value, 1e5))) return false;
  if (!turn) return true;
  const { gains, heat, rise, ends, returns } = turn;
  return (
    Array.isArray(gains) &&
    gains.length === 3 &&
    gains.every((gain) => count(gain, 1000) && gain % 10 === 0) &&
    count(heat, 4) &&
    [-1, 0, 1].includes(turn.stock) &&
    [rise, ends, returns].every((flag) => typeof flag === "boolean") &&
    !(ends && (rise || sum(gains))) &&
    !(returns && !ends)
  );
}
