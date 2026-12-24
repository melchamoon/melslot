/** The phone to stand in for: the middle of the range three generations ago. */
export const phone = {
  name: "3世代前（2023年）のミドルレンジ相当",
  viewport: { width: 412, height: 892 },
  scale: 2.625,
  /** The score Chrome DevTools aims at for its mid-tier mobile preset. */
  cpuScore: 1000,
  /** How much longer it takes than an Apple M1 to draw the same 3D picture. */
  gpuShare: 6,
  /** Nanoseconds to blend one pixel: half of the published fill rate. */
  pixel: 0.2,
};
/** Multiply-adds per second an Apple M1 sustains in the reference shader. */
const m1Rate = 5.1e11;
/** One refresh of a 60 Hz screen in ms. */
export const refresh = 1000 / 60;

/** How long this machine takes for known amounts of work in every refresh. */
export interface GpuPoint {
  /** Multiply-adds. */
  work: number;
  ms: number;
}
/**
 * Translates a time measured here into the time of the phone. A chip slows its
 * clock down under a light load, so a single factor would not do: this looks
 * up how much of the reference work takes the same time here.
 */
export function phoneTime(ms: number, curve: readonly GpuPoint[]) {
  const points = [{ work: 0, ms: 0 }];
  // Noise can make more work look faster. Keep the curve rising.
  for (const point of curve.toSorted((a, b) => a.work - b.work))
    if (point.ms > points.at(-1)!.ms) points.push(point);
  if (points.length < 2) return undefined;
  const above = points.findIndex((point) => point.ms >= ms);
  const right = above < 0 ? points.length - 1 : Math.max(1, above);
  const [low, high] = [points[right - 1], points[right]];
  const share = (ms - low.ms) / (high.ms - low.ms);
  const work = low.work + share * (high.work - low.work);
  return (work / (m1Rate / phone.gpuShare)) * 1000;
}

export const median = (values: readonly number[]) => quantile(values, 0.5);
export function quantile(values: readonly number[], share: number) {
  const sorted = values.toSorted((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))];
}

/**
 * Finds the slowdown that brings this machine to the score of the phone. The
 * score does not fall in step with the slowdown, so it is measured again.
 */
export async function calibrate(score: (rate: number) => Promise<number>) {
  const own = await score(1);
  let rate = Math.max(1, own / phone.cpuScore);
  let reached = own;
  for (let i = 0; i < 4; i++) {
    reached = await score(rate);
    if (Math.abs(reached / phone.cpuScore - 1) < 0.04) break;
    rate = Math.max(1, (rate * reached) / phone.cpuScore);
  }
  return { own, reached, rate: Math.round(rate * 100) / 100 };
}
