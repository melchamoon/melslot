/** The screen that all of them share, about the same on every phone since 2018. */
const screen = { viewport: { width: 412, height: 892 }, scale: 2.625 };
/**
 * The phones to stand in for. High quality has to stay on the first two. The
 * others are too slow for it and need a lighter picture.
 *
 * - cpuScore: the score in the benchmark of Chrome DevTools. That of "mid" is
 *   what its mid-tier mobile preset aims at.
 * - gpuShare: how much longer it takes than an Apple M1 to draw the same 3D
 *   picture.
 * - pixel: nanoseconds to blend one pixel, half of the published fill rate of
 *   "mid". The others follow their gpuShare.
 */
export const phones = {
  upper: {
    ...screen,
    name: "4世代前（2022年）のミドルレンジ上位相当",
    cpuScore: 1450,
    gpuShare: 2.8,
    pixel: 0.093,
  },
  mid: {
    ...screen,
    name: "3世代前（2023年）のミドルレンジ相当",
    cpuScore: 1000,
    gpuShare: 6,
    pixel: 0.2,
  },
  old: {
    ...screen,
    name: "6世代前（2020年）のミドルレンジ相当",
    cpuScore: 730,
    gpuShare: 17,
    pixel: 0.57,
  },
  entry: {
    ...screen,
    name: "4世代前（2022年）のエントリー相当",
    cpuScore: 220,
    gpuShare: 34,
    pixel: 1.13,
  },
};
export type PhoneId = keyof typeof phones;
export type Phone = (typeof phones)[PhoneId];
export const isPhone = (id: string): id is PhoneId => id in phones;
export const phone: Phone = phones.mid;

/** Multiply-adds per second an Apple M1 sustains in the reference shader. */
const m1Rate = 5.1e11;
/** One refresh of a 60 Hz screen in ms. */
export const refresh = 1000 / 60;

/** Milliseconds the phone takes for that many multiply-adds. */
export const phoneTime = (effort: number, { gpuShare } = phone) =>
  (effort / (m1Rate / gpuShare)) * 1000;
/** Milliseconds it takes to blend the pixels of so many full screens. */
export const assemblyTime = (
  screens: number,
  { viewport, scale, pixel } = phone,
) => (screens * viewport.width * viewport.height * scale ** 2 * pixel) / 1e6;

export const median = (values: readonly number[]) => quantile(values, 0.5);
export function quantile(values: readonly number[], share: number) {
  const sorted = values.toSorted((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))];
}

/**
 * Finds the slowdown that brings this machine to the score of the phone. The
 * score does not fall in step with the slowdown, so it is measured again.
 */
export async function calibrate(
  score: (rate: number) => Promise<number>,
  { cpuScore } = phone,
) {
  const own = await score(1);
  let rate = Math.max(1, own / cpuScore);
  let reached = own;
  for (let i = 0; i < 4; i++) {
    reached = await score(rate);
    if (Math.abs(reached / cpuScore - 1) < 0.04) break;
    rate = Math.max(1, (rate * reached) / cpuScore);
  }
  return { own, reached, rate: Math.round(rate * 100) / 100 };
}
