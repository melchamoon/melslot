import type { Technique } from "./types.ts";
export const stages = [1, 3, 4] as const;

const won = { short: 18, medium: 25, limits: [5, 20, 100] };
const missed = { short: 18, medium: 30, limits: [40, 70, 100] };

// After trimming repeated colours, a blue peak permits one charge,
// green permits two and red permits all three.
function chargeLengths(plan: typeof won, guaranteed = false) {
  const [blue, green] = guaranteed ? [0, 0] : plan.limits;
  const long = 100 - plan.short - plan.medium;
  return {
    two: (plan.medium * (100 - blue) + long * (green - blue)) / 10000,
    three: (long * (100 - green)) / 10000,
  };
}
export const chargeWeights = {
  hit: chargeLengths(won),
  guaranteed: chargeLengths(won, true),
  miss: chargeLengths(missed),
};

// Independent decimal cells of the original conditional roll. No draw
// is borrowed from a future role.
export function chargePlan(hit: boolean, seed: number) {
  const ticket = Math.min(99999999, Math.floor(seed * 100000000));
  const colour = Math.floor(ticket / 1000000);
  const { limits, short, medium } = hit ? won : missed;
  const peak = stages[limits.findIndex((n) => colour < n)];
  const length = Math.floor(ticket / 10000) % 100;
  const total = length < short ? 2 : length < short + medium ? 3 : 4;
  const actor = Math.floor(ticket / 100) % 100;
  const pair = actor < (hit ? 40 : 18);
  const power = ticket % 100;
  const tier = power < (hit ? 12 : 65) ? 0 : power < (hit ? 65 : 95) ? 1 : 2;
  const move: Technique =
    // Preserve the original Twin Impact selection rate.
    hit && colour >= 85
      ? 6
      : pair
        ? tier === 0
          ? 3
          : 6
        : actor % 2
          ? ([1, 4, 7] as const)[tier]
          : ([2, 5, 8] as const)[tier];
  return { total, peak, move, route: 1 - (seed * 100000000 - ticket) } as const;
}

// V wins and new wins on the failure lever count toward the target,
// but only non-V wins secured by the first attack can stage a loss.
export function revivalRates({
  hit,
  miss,
  upgrade: q,
}: {
  hit: number;
  miss: number;
  upgrade: number;
}) {
  const l = 1 - q;
  const { two, three } = chargeWeights.miss;
  const unresolved =
    miss * l ** 2 * (1 - two - three + two * l + three * l ** 2);
  const eligible = hit + (miss - unresolved);
  const wins = q + miss - unresolved * l;
  return {
    lost: unresolved / (q + miss),
    win: eligible > 0 ? Math.min(1, (0.15 * wins) / eligible) : 0,
  };
}
