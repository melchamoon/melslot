import type { Clip } from "./engine/types.ts";

// The 7 alignments, DUAL DRIVE and the return to a set have no film.
type Filmless =
  "bonus" | "double" | "blue" | "premium" | "legend" | "session" | "encore";
export type Film =
  Exclude<Clip, Filmless> | "stage-duo" | "stage-drum" | "stage-guitar";
interface Title {
  at: number;
  text: string;
}

const finaleTitle = { at: 11.21, text: "NEXT STAGE" };

// The first frame starts at the visual accent in each cut. These are
// playback seconds, independent of monitor refresh rate and game time.
const titles: Partial<Record<Film, readonly Title[]>> = {
  // RUSH plays behind its award art without a film title in play.
  finale: [finaleTitle],
};

export function titleAt(clip: Film, time: number) {
  return titles[clip]?.find(({ at }) => time >= at);
}

function drawTitle(box: HTMLDivElement, title?: Title) {
  box.hidden = !title;
  box.replaceChildren();
  if (!title) return;
  const words = document.createElement("b");
  words.textContent = title.text;
  box.append(words);
}

export function finaleStillTitle() {
  const box = document.createElement("div");
  box.className = "filmTitle still";
  box.dataset.film = "finale";
  drawTitle(box, finaleTitle);
  return box;
}

export function followFilm(
  player: HTMLVideoElement,
  clip: Film,
  score?: (time: number) => void,
) {
  if (!titles[clip] && !score) return null;
  const box = document.createElement("div");
  box.className = "filmTitle";
  box.dataset.film = clip;
  box.hidden = true;
  player.after(box);
  let last: Title | undefined;
  let active = true;
  function follow() {
    if (!active) return;
    if (!document.hidden && !player.hidden && player.readyState >= 2) {
      const time = player.currentTime;
      const current = titleAt(clip, time);
      if (current !== last) {
        drawTitle(box, current);
        last = current;
      }
      score?.(time);
      if (player.ended) return;
    }
    frame = requestAnimationFrame(follow);
  }
  let frame = requestAnimationFrame(follow);
  return () => {
    active = false;
    cancelAnimationFrame(frame);
    box.remove();
  };
}
