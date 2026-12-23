import { spinCard } from "./spin-card.ts";
import { element } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { drawTitle, titleCard } from "./title-card.ts";

const lcd = element(".lcd");
const words = {
  live: ["ライブ", "RUSH！"],
  encore: ["アンコール", "RUSH！"],
  upper: ["超ライブ", "RUSH！"],
};
const entry = spinCard();
// The reels wait for the entry card. Its removal starts them.
export const holdingReels = () => entry.holdingReels;

// Only a new, accepted lever starts a title. A restored save goes straight to
// the stage.
export function syncLiveEntry(s: GameState, paused: boolean) {
  entry.sync(s.spin, paused);
}

// An entry can share the return clip, but never a result or a bonus order.
// Restrict both the visual and its lifetime to this actual spin.
// Lever, then the card, then the reels: redraw holds them until it ends.
export function liveStart(
  s: GameState,
  redraw: () => void,
  { upgrade, onset }: { upgrade: boolean; onset: number },
) {
  if (
    !s.spin ||
    s.spin.verdict ||
    document.hidden ||
    lcd.querySelector("#bonusOrder:not([hidden])")
  )
    return;
  const name = s.phase === "st" ? "encore" : upgrade ? "upper" : "live";
  const card = titleCard(name, words[name]);
  card.id = "encoreStart";
  card.setAttribute("role", "status");
  const { ms } = drawTitle(card, name, { elapsed: (now) => now - onset });
  entry.mount(lcd, card, s.spin, ms, redraw);
  redraw();
}
