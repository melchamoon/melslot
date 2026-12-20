import { storyRates } from "./st-trigger.ts";
import { storyLevel } from "./hold-story.ts";
import { chargeWeights } from "./story-lights.ts";
import type { GameState } from "./types.ts";

// Each charge gets one first stop. Only the last charge cannot announce
// another colour. Count opportunities, so a three-charge story contributes two.
export function chargeCutRates(s: GameState) {
  const rates = storyRates(s);
  const { hit, miss, upgrade: q } = rates;
  const l = 1 - q;
  const { hit: win, guaranteed, miss: loss } = chargeWeights;
  const { two: missTwo, three: missThree } = loss;
  const eligible =
    hit * (win.two + 2 * win.three) +
    (q - hit) * (guaranteed.two + 2 * guaranteed.three) +
    miss * (missTwo + 2 * missThree);
  const total = q + miss + eligible;
  const white = eligible / 2;
  // The current lever has already drawn. Unresolved entries can still win
  // through the failure lever.
  const pending = miss * ((missTwo + missThree) * l + missThree * l ** 2);
  const secured = eligible - pending;
  const losses = miss * (missTwo * l ** 4 + 2 * missThree * l ** 5);
  // Only pending entries can lose. Choose their share of red cuts so
  // that one quarter of all red cuts lose.
  const target = 0.75;
  const pendingShare = losses ? ((1 - target) * pending) / losses : Infinity;
  const securedShare = 1 - pendingShare;
  // White reserves half of each pool. Lower the overall cut frequency
  // if either pool cannot supply its share of the requested red cuts.
  const red =
    securedShare < 0 || !pending
      ? 0
      : Math.max(
          0,
          Math.min(
            0.3 * total - white,
            pending / (2 * pendingShare),
            securedShare ? secured / (2 * securedShare) : Infinity,
          ),
        );
  return {
    white: white / total,
    red: red / total,
    securedRed: red && secured ? (red * securedShare) / secured : 0,
    pendingRed: red ? (red * pendingShare) / pending : 0,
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
  if (roll < 0.5) return "white";
  const rates = chargeCutRates(s);
  return roll < 0.5 + (next.right ? rates.securedRed : rates.pendingRed)
    ? "red"
    : "none";
}
