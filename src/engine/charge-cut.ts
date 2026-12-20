import { storyRates } from "./st-trigger.ts";
import { storyLevel } from "./hold-story.ts";
import { chargeWeights } from "./story-lights.ts";
import type { GameState } from "./types.ts";

// Each charge gets one first stop. Only the last charge cannot announce
// another colour. Count opportunities, so a three-charge story contributes two.
export function chargeCutRates(s: GameState) {
  const rates = storyRates(s);
  const { miss, upgrade: q } = rates;
  const l = 1 - q;
  const { hit: win, miss: loss } = chargeWeights(s, rates);
  const [, missTwo, missThree] = loss;
  const eligible = q * (win[1] + 2 * win[2]) + miss * (missTwo + 2 * missThree);
  const total = q + miss + eligible;
  const pending = miss * ((missTwo + missThree) * l + missThree * l ** 2);
  const secured = eligible - pending;
  const losses = miss * (missTwo * l ** 4 + 2 * missThree * l ** 5);
  if (!pending || !losses) {
    const white = Math.min(eligible / 2, 0.3 * total);
    return {
      white: white / total,
      red: 0,
      securedWhite: white / secured,
      pendingWhite: 0,
      securedRed: 0,
      pendingRed: 0,
    };
  }
  // White retains half of the opportunities where that gives at most 75%
  // expectation. At higher hit rates reserve some wins for the red cue.
  const whiteTarget = Math.min(0.75, 1 - losses / eligible);
  const pendingWhiteShare = ((1 - whiteTarget) * pending) / losses;
  const securedWhiteShare = 1 - pendingWhiteShare;
  const white = Math.min(
    eligible / 2,
    pending / (2 * pendingWhiteShare),
    secured / (2 * securedWhiteShare),
  );
  const pendingRedShare = (0.15 * pending) / losses;
  const securedRedShare = 1 - pendingRedShare;
  const red = Math.max(
    0,
    Math.min(
      0.3 * total - white,
      0.8 * white,
      (pending - white * pendingWhiteShare) / pendingRedShare,
      (secured - white * securedWhiteShare) / securedRedShare,
    ),
  );
  return {
    white: white / total,
    red: red / total,
    securedWhite: secured ? (white * securedWhiteShare) / secured : 0,
    pendingWhite: (white * pendingWhiteShare) / pending,
    securedRed: secured ? (red * securedRedShare) / secured : 0,
    pendingRed: (red * pendingRedShare) / pending,
  };
}

export function chargeCut(s: GameState, random: () => number) {
  const h = s.hold;
  const next = s.spin?.rush?.hold;
  if (
    !h?.total ||
    !next ||
    h.left < 3 ||
    storyLevel({ ...s, hold: next }) <= storyLevel(s)
  )
    return "none";
  if (h.chargeCut) return h.chargeCut;
  const roll = random();
  const rates = chargeCutRates(s);
  const white = next.right ? rates.securedWhite : rates.pendingWhite;
  const red = next.right ? rates.securedRed : rates.pendingRed;
  return roll < white ? "white" : roll < white + red ? "red" : "none";
}
