export const giftInterval = 100;
export const giftLimit = 10;
export const livePointLimit = giftLimit * giftInterval;

export function giftCount(points: number) {
  return Math.floor(points / giftInterval);
}
