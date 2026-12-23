import { spinCard } from "./spin-card.ts";
import { element } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { playTitle, titles, type TitleName } from "./rush-title/player.ts";
import "./styles/gold-letters.css";
import "./styles/rush-title.css";

export { prepareTitles } from "./rush-title/player.ts";

const lcd = element(".lcd");
const stillMs = 1580;
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const entry = spinCard();
// The reels wait for the entry card. Its removal starts them.
export const holdingReels = () => entry.holdingReels;

// Only a new, accepted lever starts a title. A restored save goes straight to
// the stage.
export function syncLiveEntry(s: GameState, paused: boolean) {
  entry.sync(s.spin, paused);
}

// The words are read out, and they stand in for the drawn title until it is
// ready or where the graphics driver cannot draw it.
function goldWords(name: TitleName) {
  const title = document.createElement("strong");
  for (const text of titles[name].words) {
    const word = document.createElement("b");
    word.className = "gold-letters";
    word.dataset.text = word.textContent = text;
    title.append(word);
  }
  return title;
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
  const card = document.createElement("div");
  card.id = "encoreStart";
  card.setAttribute("role", "status");
  card.dataset.title = name;
  card.append(goldWords(name));
  const drawn = playTitle(name, onset, calm.matches);
  if (drawn) card.append(drawn.canvas);
  card.toggleAttribute("data-still", calm.matches || !drawn);
  const ms = calm.matches ? stillMs : titles[name].seconds * 1000;
  card.style.setProperty("--title-ms", ms + "ms");
  entry.mount(lcd, card, s.spin, ms, () => {
    drawn?.stop();
    redraw();
  });
  redraw();
}
