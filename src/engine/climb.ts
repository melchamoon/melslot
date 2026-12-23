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
      older one is spent leaves the stock as it was. */
  stock: number;
};
export type Climb = {
  /** The layer they fly in, 1 to 6. */
  stage: number;
  /** Games since they entered it. */
  stay: number;
  games: number;
  /** Climbs that rare roles have put aside for games that would not climb. */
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

/** What one stop adds in every layer below the moon. */
const stops: readonly Table[] = [
  [
    [10, 40],
    [20, 35],
    [30, 25],
  ],
  [
    [10, 18],
    [20, 28],
    [30, 28],
    [50, 20],
    [100, 6],
  ],
  [
    [20, 14],
    [30, 26],
    [50, 35],
    [100, 22],
    [200, 3],
  ],
  [
    [30, 12],
    [50, 33],
    [100, 43],
    [200, 10],
    [300, 2],
  ],
  [
    [50, 18],
    [100, 49],
    [200, 26],
    [300, 6],
    [500, 1],
  ],
];
/** What a third stop adds alone: for every game on the moon and for a small
    role after the ten games. */
const prizes: readonly Table[] = [
  [[50, 1]],
  [
    [50, 30],
    [100, 60],
    [200, 10],
  ],
  [
    [100, 60],
    [200, 35],
    [300, 5],
  ],
  [
    [100, 15],
    [200, 45],
    [300, 33],
    [500, 7],
  ],
  [
    [200, 25],
    [300, 40],
    [500, 32],
    [1000, 3],
  ],
  [
    [300, 21],
    [400, 18],
    [500, 16],
    [600, 14],
    [700, 12],
    [800, 9],
    [900, 6],
    [1000, 4],
  ],
];
/** What the third stop of a rare role adds, whether they climb or not. */
const rares: readonly Table[] = [
  [
    [50, 30],
    [100, 55],
    [200, 15],
  ],
  [
    [100, 60],
    [200, 30],
    [300, 10],
  ],
  [
    [200, 60],
    [300, 30],
    [500, 10],
  ],
  [
    [300, 65],
    [500, 32],
    [1000, 3],
  ],
  [
    [300, 30],
    [500, 60],
    [1000, 10],
  ],
  [
    [500, 8],
    [600, 12],
    [700, 18],
    [800, 22],
    [900, 20],
    [1000, 20],
  ],
];
/** Chance of the next layer in one game, from the second layer on. The first
    game always leaves the clouds. */
const rises = [0.32, 0.3, 0.27, 0.22];
const comeback = 0.1;
/** Colours under the lever start at these numbers. The moon asks for more. */
const promises = [50, 100, 300, 500];
const moonPromises = [400, 500, 700, 1000];

export function drawClimb(
  { stage, stock }: Climb,
  left: number,
  role: Role,
  rng: Random,
): ClimbTurn {
  const extra = !left;
  const ends = extra && role === "miss";
  const rare = rareRole(role);
  // A climb pays nothing by itself. It opens the better table of the next
  // layer, so the flight never climbs where it may end right after.
  const open = left > 1 && stage < climbTop;
  const own = open && (stage === 1 || rng() < rises[stage - 2]);
  const spent = open && !own && stock > 0;
  // Where they cannot climb any more, a climb in stock still lends the table
  // of the next layer.
  const level = open || !stock ? stage : Math.min(climbTop, stage + 1);
  const top = level === climbTop;
  const once = extra || top;
  const stop = () => draw(rng, stops[level - 1]);
  const first = once ? 0 : stop();
  const second = once ? 0 : stop();
  let third = 0;
  if (!ends) {
    if (rare) third = draw(rng, rares[level - 1]);
    else third = once ? draw(rng, prizes[level - 1]) : stop();
    third = Math.max(third, leastGain - first - second);
  }
  const gains = [first, second, third];
  const rise = own || spent;
  const best = tierOf(Math.max(...gains), top ? moonPromises : promises);
  return {
    gains,
    heat: ends
      ? Number(rng() < 0.2)
      : showHeat(rng, Math.max(rise ? 2 : 0, best)),
    rise,
    ends,
    returns: ends && rng() < comeback,
    // The new one serves from the next game on.
    stock: Number(rare) - Number(spent),
  };
}

/** Books the third stop. Returns the games to go, or 0 with `ends` set. */
export function flyOn(climb: Climb, left: number) {
  const { turn } = climb;
  if (!turn) throw new Error("Missing DUAL DRIVE turn");
  climb.games++;
  climb.stock += turn.stock;
  climb.stay = turn.rise ? 0 : climb.stay + 1;
  if (turn.rise) climb.stage++;
  if (turn.ends) return turn.returns ? comebackGames : 0;
  return Math.max(0, left - 1);
}

const count = (value: unknown, limit: number) =>
  typeof value === "number" &&
  Number.isSafeInteger(value) &&
  value >= 0 &&
  value <= limit;
/** A saved flight keeps only numbers that the stage can show. */
export function validClimb({ stage, stay, games, stock, turn }: Climb) {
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
