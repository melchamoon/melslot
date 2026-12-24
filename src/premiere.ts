import type { GameState, Random } from "./engine/types.ts";

// A present for a win that has already been announced. It replaces only the
// picture behind the confirmed words, and the three share one condition, so
// none of them hints at the kind of bonus.
export const premieres = {
  studio: { title: "満員御礼", art: "assets/premiere-studio" },
  plush: { title: "特等席", art: "assets/premiere-plush" },
  dream: { title: "夢の構図", art: "assets/premiere-dream" },
} as const;
export type Premiere = keyof typeof premieres;
export const premiereIds = Object.keys(premieres).filter(isPremiere);
export function isPremiere(value: unknown): value is Premiere {
  return typeof value === "string" && Object.hasOwn(premieres, value);
}
// Out of the announced LIVE JUDGE cards. See docs/after-school.md.
export const premiereRate = 1 / 28;

const display: Random = () =>
  crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
// The card of an ordinary live bonus. DUAL DRIVE and the prologue have
// their own entrance and keep it. After the promise of a middle cherry the
// same card can still lead to DUAL DRIVE, so a present would rule it out.
const announced = (s: GameState) =>
  s.bonusNotice?.kind === "judge" && !s.scene?.pledge;

// Called once by the lever that publishes the card.
export function drawPremiere(s: GameState, rng: Random = display) {
  delete s.premiere;
  if (!announced(s) || rng() >= premiereRate) return;
  s.premiere = premiereIds[Math.floor(rng() * premiereIds.length)];
}

export function restorePremiere(s: GameState, saved: GameState) {
  delete s.premiere;
  if (announced(s) && isPremiere(saved.premiere)) s.premiere = saved.premiere;
}
