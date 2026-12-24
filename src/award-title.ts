import { playSample, stopSample, type Effect } from "./audio.ts";
import { holdTitle, titleCard } from "./title-card.ts";
import { superMoment } from "./titles/scenes/session.ts";
import type { TitleName } from "./titles/titles.ts";
import "./styles/award-title.css";

/** The words of an award card. */
export type Heading = {
  title: TitleName;
  lines: readonly string[];
  /** What is at stake, in small letters below the title. */
  caption?: string;
  /** Read out first. The card draws it in its own way. */
  note?: string;
};

type Blow = readonly [ms: number, cue: Effect];
// Its kicks run up to the landing of the title, a third of a second in.
const opening: Blow = [0, "sessionTitle"];
// The two rare wins share it, so the sound never tells which one it is.
const hammer: readonly Blow[] = [
  [600, "jackpotHit"],
  [840, "jackpotHit"],
];
const blows: Partial<Record<TitleName, readonly Blow[]>> = {
  session: [opening],
  superSession: [opening, [superMoment * 1000, "superSessionTitle"]],
  // The drum strikes again after 583 ms, in the same recording.
  wagakki: [[387, "wagakkiTitle"]],
  rushFixed: hammer,
  driveFixed: hammer,
};

function captionOf(text: string) {
  const caption = document.createElement("em");
  caption.className = "award-caption";
  caption.style.setProperty("--letters", String(text.length));
  // The space only separates it from the title when both are read out.
  caption.textContent = " " + text;
  return caption;
}

/**
 * Puts the title on the card, where it stays until the next lever. `turn` is
 * called when 超 breaks in, and at once if nothing leads up to it.
 */
export function awardTitle(
  award: HTMLElement,
  { title, lines, caption, note }: Heading,
  fresh: boolean,
  turn: () => void,
) {
  const card = titleCard(title, lines);
  if (note) {
    const small = document.createElement("small");
    small.textContent = note + " ";
    card.prepend(small);
  }
  award.append(card);
  const plays = holdTitle(card, title, {
    fresh,
    ground: award.querySelectorAll(":scope > img"),
  });
  card.toggleAttribute("data-plays", plays);
  if (caption) card.append(captionOf(caption));
  const sounds = plays ? (blows[title] ?? []) : [];
  const timers = sounds.map(([ms, cue]) =>
    setTimeout(() => playSample(cue), ms),
  );
  let turning: ReturnType<typeof setTimeout> | undefined;
  if (title !== "superSession" || !plays) turn();
  else {
    const moment = superMoment * 1000;
    card.style.setProperty("--moment", moment + "ms");
    // Until then the card is a session like any other, also when read out.
    const crown = card.querySelector("b");
    crown?.setAttribute("aria-hidden", "true");
    if (caption) {
      const usual = captionOf(caption);
      usual.setAttribute("aria-hidden", "true");
      card.append(usual);
    }
    turning = setTimeout(() => {
      stopSample("sessionTitle", 0.05);
      crown?.removeAttribute("aria-hidden");
      turn();
    }, moment);
  }
  const hush = () => {
    timers.forEach(clearTimeout);
    stopSample("wagakkiTitle", 0.09);
  };
  return {
    /** Silences the blows that are still to come. */
    hush,
    remove() {
      hush();
      clearTimeout(turning);
      card.remove();
    },
  };
}
