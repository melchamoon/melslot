const qualities = ["auto", "high", "light"] as const;
export type Quality = (typeof qualities)[number];
export const restoreQuality = (saved: unknown): Quality =>
  qualities.find((quality) => quality === saved) ?? "auto";

/** How sharp the titles and the stages in the sky are drawn. */
export const drawing: { quality: Quality } = { quality: "auto" };
