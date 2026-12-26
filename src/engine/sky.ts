import { type SkillProgress } from "../skills/progress.ts";
import type { Random, Role } from "./types.ts";

// STAR MINE builds the SKY BONUS amount. Three games load the tubes with
// shells and the next one fires them all. One lever decides its whole turn, so
// a reload keeps the result and the screen never draws for itself.
export type SkyTurn = {
  /** Shells fired by the first, second and third stop, then the closing one
      that goes up by itself after the third. */
  gains: number[][];
  /** Shells this turn loads, in the order of the stops. */
  load?: number[];
  /** Expectation the lever may show, 0 to 4. It may promise too little. */
  heat: number;
  /** The zone only looks over. The next lever brings one more round. */
  returns: boolean;
};

export type SkyAmount = {
  kind: "blue";
  /** Everything the stops have shown so far. */
  value: number;
  games: number;
  /** Games to go. The last one fires. */
  left: number;
  /** Loaded shells by reel, the first one at the bottom. */
  stock: number[][];
  /** Kept after the third stop until the next lever. */
  turn: SkyTurn | null;
};

export type Table = readonly (readonly [value: number, weight: number])[];
export function draw(rng: Random, table: Table) {
  let roll = rng() * table.reduce((total, [, weight]) => total + weight, 0);
  for (const [value, weight] of table) if ((roll -= weight) < 0) return value;
  return table[table.length - 1][0];
}
export const sum = (list: readonly number[]) =>
  list.reduce((total, n) => total + n, 0);

// The roles keep their own odds. Only what they are worth here changes.
const strength = {
  miss: 0,
  premium: 0,
  bell: 0,
  replay: 0,
  chance: 1,
  cherry: 1,
  melon: 1,
  strong: 2,
  middleCherry: 2,
} as const satisfies Record<Role, number>;
export const rareRole = (role: Role) => strength[role] > 0;

export const tierOf = (value: number, steps: readonly number[]) =>
  steps.filter((step) => value >= step).length;
// Colours under the lever: none, blue, green, red, rainbow. A big result may
// follow a weak colour. Red keeps a small doubt, and only rainbow is certain.
export function showHeat(rng: Random, tier: number) {
  const roll = rng();
  if (tier >= 4) return roll < 0.6 ? 4 : roll < 0.85 ? 3 : 0;
  if (tier > 0 && tier < 3 && roll > 0.994) return 3;
  return Math.max(0, roll < 0.56 ? tier : roll < 0.8 ? tier - 1 : 0);
}

export const mineLoads = 3;
/** One game loads at least this much, and the closing shell adds its own. */
export const leastLoad = 50;
export const leastFinale = 150;
/** The rules above add up to the least a blue seven can pay. */
export const skyFloor = mineLoads * leastLoad + leastFinale;
export const shellValues = [10, 20, 30, 50, 100, 200] as const;
const shells: Table = [
  [10, 42],
  [20, 34],
  [30, 18.5],
  [50, 4],
  [100, 1.45],
  [200, 0.05],
];
const rareShells: Table = [
  [50, 1],
  [100, 1],
];
const finales: Table = [
  [leastFinale, 56.5],
  [200, 38.5],
  [250, 4.5],
  [300, 0.5],
];
const rareFinales: Table = [
  [200, 72],
  [250, 24],
  [300, 4],
];
const comeback = 0.08;
// The round after a comeback closes with a smaller shell.
const encores: Table = [
  [50, 95],
  [100, 5],
];

function load(role: Role, rng: Random) {
  const list = [0, 1, 2].map(() => draw(rng, shells));
  const [first, second] = list;
  // The last stop makes up for two small ones, and it carries the rare role.
  const rare = [0, draw(rng, rareShells), 200][strength[role]];
  list[2] = Math.max(list[2], leastLoad - first - second, rare);
  return list;
}
export function drawTurn(
  a: SkyAmount,
  role: Role,
  rng: Random,
  levels: SkillProgress["levels"] = {},
) {
  if (a.left > 1) {
    const list = load(role, rng);
    if (a.games === mineLoads - 1 && levels.rainbowShell) {
      const target = levels.doubleRainbow ? 2 : 1;
      let need =
        target - [...a.stock.flat(), ...list].filter((v) => v === 200).length;
      for (let i = list.length - 1; i >= 0 && need > 0; i--) {
        if (list[i] === 200) continue;
        list[i] = 200;
        need--;
      }
    }
    const tier = tierOf(Math.max(...list), [30, 50, 100, 200]);
    a.turn = {
      gains: [[], [], [], []],
      load: list,
      heat: showHeat(rng, tier),
      returns: false,
    };
    return;
  }
  const encore = a.games > mineLoads;
  const finale = Math.max(
    draw(rng, encore ? encores : finales),
    encore ? 0 : [leastFinale, 200, 250, 300][levels.grandFinale ?? 0],
    rareRole(role) ? (encore ? 100 : draw(rng, rareFinales)) : 0,
  );
  const steps = encore ? [50, 100] : [leastFinale, 200, 250, 300];
  a.turn = {
    gains: [[], [], [], [finale]],
    heat: showHeat(rng, tierOf(finale, steps)),
    returns:
      !encore && rng() < [comeback, 0.2, 0.35, 0.5][levels.mineRevival ?? 0],
  };
}

export const openSky = (): SkyAmount => ({
  kind: "blue",
  value: 0,
  games: 0,
  left: mineLoads + 1,
  stock: [[], [], []],
  turn: null,
});

/** Books one stop. The third also books the closing shell. True closes the
    zone. */
export function stopTurn(a: SkyAmount, reel: number, count: number) {
  const { turn } = a;
  if (!turn) return false;
  if (turn.load) a.stock[reel].push(turn.load[count - 1]);
  else turn.gains[count - 1] = a.stock[reel].splice(0);
  a.value += sum(turn.gains[count - 1]);
  if (count < 3) return false;
  a.value += sum(turn.gains[3]);
  a.games++;
  // A comeback loads one more round, then the tubes fire again.
  a.left = turn.returns ? 2 : a.left - 1;
  return !a.left;
}

const count = (value: unknown, limit: number) =>
  typeof value === "number" &&
  Number.isSafeInteger(value) &&
  value >= 0 &&
  value <= limit;
const shellList = (value: unknown, values: readonly number[]) =>
  Array.isArray(value) &&
  value.length <= mineLoads &&
  value.every((n) => values.includes(n));
const closers = [...encores, ...finales].map(([value]) => value);
function validTurn({ gains, load: list, heat, returns }: SkyTurn) {
  return (
    Array.isArray(gains) &&
    gains.length === 4 &&
    gains.slice(0, 3).every((stop) => shellList(stop, shellValues)) &&
    count(heat, 4) &&
    typeof returns === "boolean" &&
    (list === undefined
      ? shellList(gains[3], closers) && gains[3].length === 1
      : shellList(list, shellValues) &&
        list.length === 3 &&
        !gains.flat().length &&
        !returns)
  );
}
/** A saved zone keeps only numbers that the stage can show. */
export function validSky(a: SkyAmount) {
  const { kind, value, games, left, stock, turn } = a;
  return (
    kind === "blue" &&
    count(value, 1e6) &&
    value % 10 === 0 &&
    count(games, 1e5) &&
    count(left, mineLoads + 1) &&
    left > 0 &&
    Array.isArray(stock) &&
    stock.length === 3 &&
    stock.every((reel) => shellList(reel, shellValues)) &&
    !!turn &&
    typeof turn === "object" &&
    (!turn.returns || games <= mineLoads + 1) &&
    validTurn(turn)
  );
}
