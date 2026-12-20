import { storyRates } from "./st-trigger.ts";
import type { GameState, Technique } from "./types.ts";

export const stages = [1, 3, 4] as const;
const oldHit = [0.221, 0.323, 0.456];
const oldGuaranteed = [0.18, 0.25, 0.57];
const oldMiss = [0.508, 0.336, 0.156];
// Setting 6, upper main ST, without temporary skills.
const gentle = [0.372793578, 0.334558894, 0.292647528];
const redTarget = 0.75;

// Allocate the charge lengths from the entry probabilities. Misses can win
// on each charge, the attack and the failure lever. Therefore the probability
// of a final loss depends on how many games the selected colour allows.
export function chargeWeights(s: GameState, rates = storyRates(s)) {
  const { hit, miss, upgrade: q } = rates;
  const total = q + miss;
  const upperMain = s.upper && s.phase === "main";
  const old = oldHit.map(
    (weight, i) =>
      (hit * weight + (q - hit) * oldGuaranteed[i] + miss * oldMiss[i]) / total,
  );
  const appearance =
    upperMain || old[0] <= old[1] || old[1] <= old[2] ? [...gentle] : old;
  if (!miss) return { hit: appearance, miss: oldMiss };

  const losing = miss / total;
  const winning = q / total;
  const l = 1 - q;
  // At very low hit rates a frequent red cannot reach 75%. Reserve enough
  // wins for it by taking excess red appearances into the other colours.
  const redLossLimit = (1 - redTarget) / l ** 5;
  const redLimit = redLossLimit < 1 ? (0.95 * winning) / (1 - redLossLimit) : 1;
  const excess = Math.max(0, appearance[2] - redLimit);
  appearance[0] += excess / 2;
  appearance[1] += excess / 2;
  appearance[2] -= excess;

  const [blue, green, red] = appearance;
  const redLoss = Math.max(
    0,
    losing - blue - green,
    Math.min(
      red * redLossLimit,
      losing * red * 0.95,
      upperMain ? Infinity : losing * oldMiss[2],
    ),
  );
  const rest = losing - redLoss;
  // Bound green's losses so each final expectation rises with colour.
  const minGreen = Math.max(0, rest - blue, (redLoss * l * green) / red);
  const maxGreen = Math.min(green, rest, (rest * green) / (green + l * blue));
  const margin = Math.max(0, maxGreen - minGreen) * 0.02;
  const greenLoss = Math.min(
    maxGreen - margin,
    Math.max(minGreen + margin, losing * (upperMain ? 0.34 : oldMiss[1])),
  );
  const losses = [rest - greenLoss, greenLoss, redLoss];
  return {
    hit: appearance.map((weight, i) => (weight - losses[i]) / winning),
    miss: losses.map((weight) => weight / losing),
  };
}

// Independent decimal cells of the conditional roll. The length uses four
// cells; actor and technique retain their original draw.
export function chargePlan(s: GameState, hit: boolean, seed: number) {
  const ticket = Math.min(99999999, Math.floor(seed * 100000000));
  const length = Math.floor(ticket / 10000) / 10000;
  const weights = chargeWeights(s)[hit ? "hit" : "miss"];
  const total =
    length < weights[0] ? 2 : length < weights[0] + weights[1] ? 3 : 4;
  const actor = Math.floor(ticket / 100) % 100;
  const pair = actor < (hit ? 40 : 18);
  const power = ticket % 100;
  const tier = power < (hit ? 12 : 65) ? 0 : power < (hit ? 65 : 95) ? 1 : 2;
  const move: Technique =
    hit && Math.floor(ticket / 1000000) >= 85
      ? 6
      : pair
        ? tier === 0
          ? 3
          : 6
        : actor % 2
          ? ([1, 4, 7] as const)[tier]
          : ([2, 5, 8] as const)[tier];
  return { total, move, route: 1 - (seed * 100000000 - ticket) } as const;
}

// V wins and new wins on the failure lever count toward the target,
// but only non-V wins secured by the first attack can stage a loss.
export function revivalRates(s: GameState, rates = storyRates(s)) {
  const { hit, miss, upgrade: q } = rates;
  const l = 1 - q;
  const weights = chargeWeights(s, rates);
  const unresolved = weights.miss.map(
    (weight, i) => miss * weight * l ** (i + 2),
  );
  const eligible = weights.hit.map(
    (weight, i) => hit * weight + miss * weights.miss[i] - unresolved[i],
  );
  const pending = unresolved.reduce((a, b) => a + b, 0);
  const wins = q + miss - pending * l;
  const available = eligible.reduce((a, b) => a + b, 0);
  const target = Math.min(available, 0.15 * wins);
  // Select by the first attack's colour, so the revival can advance exactly
  // one step. Redistribute a share if its pool cannot supply enough wins.
  const shares = [0.1, 0.47, 0.43];
  if (eligible.every((weight, i) => weight >= target * shares[i])) {
    return {
      lost: pending / (q + miss),
      win: eligible.map((weight, i) =>
        weight ? (target * shares[i]) / weight : 0,
      ),
    };
  }
  let low = 0;
  let high = target / Math.min(...shares);
  for (let i = 0; i < 32; i++) {
    const scale = (low + high) / 2;
    const count = eligible.reduce(
      (sum, weight, j) => sum + Math.min(weight, scale * shares[j]),
      0,
    );
    if (count < target) low = scale;
    else high = scale;
  }
  return {
    lost: pending / (q + miss),
    win: eligible.map((weight, i) =>
      weight ? Math.min(1, (high * shares[i]) / weight) : 0,
    ),
  };
}
