import { shortTitle, subtitle } from "./brand.ts";
import type { Clip } from "./engine/types.ts";

// The 7 alignments show their still art and reels, never a film of their own.
type Filmless = "bonus" | "double" | "blue" | "premium";
export type Film =
  | Exclude<Clip, Filmless>
  | "opening"
  | "stage-duo"
  | "stage-drum"
  | "stage-guitar";
export function filmOf(clip: Clip | ""): Film | "" {
  return clip === "bonus" ||
    clip === "double" ||
    clip === "blue" ||
    clip === "premium"
    ? ""
    : clip;
}
interface Title {
  at: number;
  until?: number;
  text: string;
  tag?: string;
  counter?: boolean;
}

const finaleTitle = { at: 11.21, text: "明日の一曲目", tag: "FINALE" };

// The first frame starts at the visual accent in each cut. These are
// playback seconds, independent of monitor refresh rate and game time.
const titles: Partial<Record<Film, readonly Title[]>> = {
  // Session and RUSH play behind their award art without a title in play.
  // A set return shows the live-entry card instead.
  opening: [{ at: 14.16, text: shortTitle, tag: subtitle }],
  finale: [finaleTitle],
};

export function titleAt(clip: Film, time: number) {
  return titles[clip]?.find(
    ({ at, until }) => time >= at && (until === undefined || time < until),
  );
}

function drawTitle(box: HTMLDivElement, title?: Title) {
  box.hidden = !title;
  box.replaceChildren();
  if (!title) return;
  const words = document.createElement("b");
  box.classList.toggle("countIn", !!title.counter);
  words.textContent = title.text;
  if (box.dataset.film === "opening" && title.tag) {
    const tagline = document.createElement("small");
    tagline.textContent = title.tag;
    box.append(words, " ", tagline);
    return;
  }
  if (title.tag) {
    const tag = document.createElement("span");
    tag.textContent = title.tag;
    box.append(tag);
  }
  box.append(words);
}

export function finaleStillTitle() {
  const box = document.createElement("div");
  box.className = "filmTitle still";
  box.dataset.film = "finale";
  drawTitle(box, finaleTitle);
  return box;
}

// Attract mode uses this clock without attaching the score or touching the cabinet.
export function followFilm(
  player: HTMLVideoElement,
  clip: Film,
  score?: (time: number) => void,
  holdTitle?: () => void,
) {
  if (!titles[clip] && !score) return null;
  const box = document.createElement("div");
  box.className = "filmTitle";
  box.dataset.film = clip;
  if (clip === "opening") box.classList.add("machine-logo");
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
      if (current && holdTitle) {
        score?.(current.at);
        holdTitle();
        return;
      }
      score?.(time);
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
