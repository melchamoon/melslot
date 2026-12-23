import { element } from "./dom.ts";
import { keepTitle, playTitle, type Play } from "./titles/player.ts";
import type { Scene } from "./titles/stage.ts";
import { titles, type TitleName } from "./titles/titles.ts";
import "./styles/gold-letters.css";
import "./styles/title-card.css";

const cabinet = element("main");
const lcd = element(".lcd");
const lessMotion = matchMedia("(prefers-reduced-motion: reduce)");
export const stillMs = 1580;
/** Where motion is unwelcome, or auto play would cut it short. */
export const calm = () =>
  lessMotion.matches || cabinet.hasAttribute("data-calm");

/**
 * The words are read out, and they stand in for the drawn title until it is
 * ready or where the graphics driver cannot draw it.
 */
export function titleCard(name: TitleName, lines: readonly string[]) {
  const card = document.createElement("div");
  card.className = "title-card";
  card.dataset.title = name;
  const words = document.createElement("strong");
  for (const text of lines) {
    const word = document.createElement("b");
    word.className = "gold-letters";
    word.dataset.text = word.textContent = text;
    words.append(word);
  }
  card.append(words);
  return card;
}

/** Takes a card away without a hard cut, even in the middle of its title. */
export function clearCard(card: HTMLElement) {
  const leaving = card.animate({ opacity: 0 }, { duration: 150 });
  leaving.onfinish = leaving.oncancel = () => card.remove();
}

export type PassingCard = { card: HTMLElement; ms: number };
/** Shows one card at a time over the LCD, and each only for its own time. */
export function cardSlot() {
  let current: HTMLElement | undefined;
  let expires: ReturnType<typeof setTimeout>;
  function clear() {
    clearTimeout(expires);
    if (current) clearCard(current);
    current = undefined;
  }
  function show({ card, ms }: PassingCard) {
    clear();
    current = card;
    lcd.append(card);
    expires = setTimeout(clear, ms);
  }
  return { show, clear };
}

/**
 * Draws the title over the words of its card. It lasts for `ms`, which is
 * `rest` without motion, and its first blow lands after `impact` seconds.
 */
export function drawTitle(
  card: HTMLElement,
  name: TitleName,
  { rest = stillMs, ...play }: Omit<Play, "calm"> & { rest?: number } = {},
) {
  const still = calm();
  const drawn = playTitle(name, { ...play, calm: still });
  if (drawn) card.append(drawn.canvas);
  card.toggleAttribute("data-still", still || !drawn);
  const { seconds, shakes }: Scene = titles[name];
  const ms = still ? rest : seconds * 1000;
  card.style.setProperty("--title-ms", ms + "ms");
  const impact = still ? 0 : (shakes[0]?.[0] ?? 0);
  return { ms, impact };
}

/**
 * Draws a title that stays on its card. It plays once: a restored card, or
 * one whose title gets ready late, has it in place already. Returns whether
 * it plays now.
 */
export function holdTitle(
  card: HTMLElement,
  name: TitleName,
  { fresh, ground }: Pick<Play, "ground"> & { fresh: boolean },
) {
  const { pose }: Scene = titles[name];
  let late = false;
  let playing = false;
  card.toggleAttribute("data-still", true);
  keepTitle(name, () => {
    if (!card.isConnected) return;
    const still = calm();
    const plays = fresh && !late && !still;
    const began = performance.now();
    const settled = (now: number) => pose * 1000 + now - began;
    const drawn = playTitle(name, {
      ground,
      calm: still,
      elapsed: plays ? undefined : settled,
    });
    if (!drawn) return;
    card.append(drawn.canvas);
    card.toggleAttribute("data-still", still);
    playing = plays;
    if (!late) return;
    drawn.canvas.animate({ opacity: [0, 1] }, 200);
    card.querySelector("strong")?.animate({ opacity: [1, 0] }, 200);
  });
  late = true;
  return playing;
}
