const qualities = ["auto", "high", "light"] as const;
export type Quality = (typeof qualities)[number];
export const restoreQuality = (saved: unknown): Quality =>
  qualities.find((quality) => quality === saved) ?? "auto";

/**
 * Pixels for each CSS pixel, about 300 to the inch on a phone. The eye does not
 * tell more of them apart, so high quality may drop to this to stay smooth.
 */
export const visible = 2;
/** How sharp the titles and the stages in the sky are drawn. */
export const drawing: { quality: Quality } = { quality: "auto" };
