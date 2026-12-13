import { challenges } from "./engine/practice.ts";
import { shortTitle, subtitle } from "./brand.ts";
import type { Clip } from "./engine/types.ts";

export type Film =
  Clip | "opening" | "stage-duo" | "stage-drum" | "stage-guitar";
interface Title {
  at: number;
  until?: number;
  text: string;
  tag?: string;
  counter?: boolean;
}

// The first frame starts at the visual accent in each cut. These are
// playback seconds, independent of monitor refresh rate and game time.
const titles: Partial<Record<Film, readonly Title[]>> = {
  drum: [{ at: 0.9, text: challenges.drum[0], tag: "DRUM" }],
  guitar: [{ at: 0.96, text: challenges.guitar[0], tag: "GUITAR" }],
  duo: [{ at: 1, text: challenges.duo[0], tag: "SESSION" }],
  session: [{ at: 1.53, text: "セッション" }],
  live: [{ at: 1.85, text: "ライブ RUSH" }],
  encore: [{ at: 0.85, text: "アンコール！" }],
  // Both short films need a full beat of legible text over the 3 s plate.
  bonus: [{ at: 1.22, text: "BIG BONUS" }],
  double: [{ at: 1.22, text: "W BONUS" }],
  blue: [{ at: 2.61, text: "BLUE SOLO" }],
  episode: [{ at: 5.48, text: "金色のリザルト", tag: "EPISODE BONUS" }],
  legend: [{ at: 8.32, text: "DUAL DRIVE" }],
  countdown: [
    { at: 0.5, until: 1, text: "3", counter: true },
    { at: 1, until: 1.5, text: "2", counter: true },
    { at: 1.5, until: 2.25, text: "1", counter: true },
    { at: 2.5, text: "EXTRA TRACK" },
  ],
  premium: [
    { at: 1.64, until: 3.71, text: "PREMIUM LIVE" },
    { at: 7.4, text: "EXCELLENT！" },
  ],
  opening: [{ at: 14.16, text: shortTitle, tag: subtitle }],
  finale: [{ at: 11.21, text: "明日の一曲目", tag: "FINALE" }],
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

// A title has exactly one owner, the video beside it. The silent attract
// mode uses this clock without attaching the score or touching the cabinet.
export function followFilm(
  player: HTMLVideoElement,
  clip: Film,
  score?: (time: number) => void,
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
