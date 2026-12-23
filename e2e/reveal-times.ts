// Independent expected timings in ms. Never read the implementation clock.
export const flowerStops = [1500, 1590, 1680] as const;
export const flowerLanding = flowerStops[2];
export const bonusLanding = 2000;
export const plateEnd = 3000;

export const lightSpan = 2500;
export const releaseSpan = 130;
export const flowerUnlock = flowerLanding + lightSpan + releaseSpan;
export const bonusUnlock = bonusLanding + lightSpan + releaseSpan;
// The reels wait for the title of a RUSH. One that must not move is shorter.
export const entryTitle = {
  live: 2200,
  encore: 2400,
  upper: 3000,
  still: 1580,
} as const;
export const judgeLanding = { bonus: 1500, double: 1650, blue: 3250 } as const;
