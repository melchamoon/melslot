import { playEntrance } from "./audio.ts";
import { portraitCut } from "./portrait-cut.ts";
import { drawTitle, titleCard, type PassingCard } from "./title-card.ts";
import { relit, retry } from "./titles/scenes/retry.ts";
import "./styles/retry-title.css";

/** Boxes each letter of the failure words, to let go of them one by one. */
function loosen(words: Element) {
  const walker = document.createTreeWalker(words, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode())
    if (walker.currentNode instanceof Text) texts.push(walker.currentNode);
  const times = relit.values();
  for (const text of texts)
    text.replaceWith(
      ...Array.from(text.data, (letter) => {
        const box = document.createElement("i");
        box.textContent = letter;
        box.style.setProperty("--relit", (times.next().value ?? 0) + "s");
        return box;
      }),
    );
}

/**
 * もう一歩… of the failure screen turns into もう一回！ on that very picture.
 * The guitarist answers with a look, and the words hop on to the practice.
 */
export function retryTitle(failure: HTMLElement): PassingCard {
  const card = titleCard("retry", ["もう", "一回！"]);
  card.setAttribute("role", "status");
  // Name the destination as well. A direct pass at 8G never comes here.
  const next = document.createElement("em");
  next.textContent = "ギター練習";
  card.prepend(portraitCut(card, "normal", "string"), next);
  drawTitle(card, "retry", { ground: [failure] });
  // The rise peaks as もう一歩… changes, and もう一回！ starts the practice.
  playEntrance("rehearsal", 0.12);
  const words = failure.querySelector('[data-caption="b"]');
  if (words && !card.hasAttribute("data-still")) loosen(words);
  return { card, ms: retry.seconds * 1000 };
}
