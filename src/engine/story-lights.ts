import type { Technique } from "./types.ts";
export const stages = [1, 2, 3, 4] as const;

const short = 39,
  medium = 31;
// Independent decimal cells of the original conditional roll. No draw
// is borrowed from a future role.
export function chargePlan(hit: boolean, seed: number) {
  const ticket = Math.min(99999999, Math.floor(seed * 100000000));
  const colour = Math.floor(ticket / 1000000);
  const limits = hit ? [5, 20, 45, 100] : [40, 70, 90, 100];
  const peak = stages[limits.findIndex((n) => colour < n)];
  const length = Math.floor(ticket / 10000) % 100;
  const total = hit
    ? length < 18
      ? 2
      : length < 43
        ? 3
        : 4
    : length < short
      ? 2
      : length < short + medium
        ? 3
        : 4;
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

// All entries are the denominator. q is the chance to acquire a right on
// one more lever. A planned loss must survive both the failure and attack
// games to remain a loss. Unplanned wins on the failure lever also revive.
export function revivalRates({
  hit,
  miss,
  upgrade: q,
}: {
  hit: number;
  miss: number;
  upgrade: number;
}) {
  const entries = q + miss;
  const l = 1 - q;
  const survive =
    (l ** 2 * (short + medium * l + (100 - short - medium) * l * l)) / 100;
  const lost = (miss * survive) / entries;
  const eligible = (hit + miss * (1 - survive)) / entries;
  if (!lost) return { win: 0, loss: 0, lost };
  // Target 1/12 losses and 1/4 wins. At extreme settings or with lit
  // lamps, cap frequency before running out of eligible wins or losses.
  const target = Math.min(
    1 / 3,
    4 * lost * l * l,
    (eligible + lost * q) / (1 - 1 / (4 * l)),
  );
  const planned = target / (4 * l * l);
  return {
    lost,
    loss: planned / lost,
    win: eligible ? (target - planned - (lost - planned) * q) / eligible : 0,
  };
}
