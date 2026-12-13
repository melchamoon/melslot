import { element } from "./dom.ts";
import type { Track } from "./tracks.ts";
import type { Action } from "./dom.ts";
import type { Clip } from "./engine/types.ts";
import { isVoice, cues as voices } from "./dialogue.ts";
import { asset } from "./files.ts";
import { movieScore, chime, syncFilmTrack, speak, stopVoice } from "./audio.ts";
// The movie never owns game state. A missing codec, skipped clip or reload
// must leave exactly the same result on the cabinet.
const lcdFilm = element(HTMLVideoElement, ".lcd > video");
let film = lcdFilm;
const cabinet = element("main");
const filmLine = element("#filmLine");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
let finish: Action | null,
  suspended = false,
  watchdog: ReturnType<typeof setTimeout>,
  cueFrame: number,
  premium = false;
export type Film =
  Clip | "opening" | "aim" | "stage-duo" | "stage-drum" | "stage-guitar";
type MovieCues = [number, string][];
const filmTracks: Partial<Record<Film, Track>> = {
  episode: "bonus",
  legend: "legend",
  opening: "normal",
  finale: "finale",
};
const scores: Partial<Record<Film, MovieCues>> = {
  finale: [
    [1.03, "firework"],
    [2.81, "likeLast"],
    [5.61, "lastCrash"],
    [8.57, "tomorrow"],
    [10.035, "countTogether"],
    [10.88, "parade"],
    [11.21, "award"],
  ],
  opening: [
    [0.13, "day"],
    [2.2, "chapter0"],
    [4.46, "drum"],
    [6.8, "guitar"],
    [8.56, "feel"],
    [11, "ready"],
    [12.45, "duo"],
    [14.16, "award"],
  ],
  legend: [
    [0.06, "signal"],
    [2.19, "answer"],
    [8.32, "award"],
    [8.41, "legend"],
  ],
  countdown: [
    [0, "freeze"],
    [0.5, "tick"],
    [1.5, "tick"],
    [2.5, "tick"],
    [3.5, "downbeat"],
  ],
  double: [[1, "award"]],
  episode: [
    [0.08, "chapter4"],
    [3.404, "gold"],
    [4, "highFive"],
    [5.48, "award"],
  ],
  blue: [
    [0.82, "bend"],
    [1.45, "fill"],
    [2.61, "award"],
  ],
  premium: [
    [0, "freeze"],
    [1.64, "intro"],
    [2.51, "fill"],
    [3.71, "downbeat"],
    [5.26, "fill"],
  ],
};
export function hasCaption(clip: Clip | "opening") {
  return scores[clip]?.some(([, key]) => isVoice(key)) ?? false;
}
function scoreMovie(cues: MovieCues) {
  const caption =
    film === lcdFilm ? filmLine : document.getElementById("caption");
  let until = 0;
  function line(cue: keyof typeof voices, time: number) {
    if (!caption) return;
    const [, duration, who, words] = voices[cue];
    const actor = document.createElement("b");
    actor.dataset.voice = who;
    actor.textContent =
      who === "M" ? "めるちゃも" : who === "N" ? "ナギ" : "ふたり";
    if (caption === filmLine)
      caption.classList.toggle("above", cue === "legend" || cue === "parade");
    caption.replaceChildren(actor, words);
    until = time + duration + 0.13;
  }
  let cursor = 0;
  function follow() {
    const time = film.currentTime;
    if (caption && time > until && caption.childElementCount)
      caption.replaceChildren();
    while (cursor < cues.length && time >= cues[cursor][0]) {
      const [at, cue] = cues[cursor++];
      if (cue === "intro" || cue === "downbeat")
        cabinet.classList.remove("freeze");
      // A busy phone may miss several frames at the first decode. A
      // spoken line remains relevant for its whole subtitle interval.
      // Keep short effects on the beat and never replay expired dialogue.
      if (isVoice(cue)) {
        const remaining = at + voices[cue][1] - time;
        if (remaining > 0) line(cue, at);
        if (remaining > 0.25) void speak(cue);
      } else if (time - at < 0.32) movieScore(cue);
    }
    if (cursor < cues.length || (caption && time < until))
      cueFrame = requestAnimationFrame(follow);
  }
  cueFrame = requestAnimationFrame(follow);
}
export function showing() {
  return !!finish;
}
// Preserve the cut when the phone is locked. While a film is suspended
// it owns neither a timeout nor the next queued spin.
export function resumeFilmScore() {
  if (finish && !document.hidden && !film.paused)
    film.onplaying?.(new Event("playing"));
}
export function filmVisibility() {
  if (!finish) return;
  if (document.hidden) {
    suspended = true;
    clearTimeout(watchdog);
    film.pause();
  } else if (suspended) {
    const current = finish;
    suspended = false;
    watchdog = setTimeout(endMovie, 21000);
    film.play().catch(() => {
      if (finish === current && !suspended) endMovie();
    });
  }
}
export function endMovie() {
  if (!finish) return;
  const done = finish;
  finish = null;
  suspended = false;
  clearTimeout(watchdog);
  if (film.onplaying) stopVoice();
  film.onplaying = null;
  film.pause();
  film.hidden = true;
  filmLine.replaceChildren();
  cancelAnimationFrame(cueFrame);
  if (premium) movieScore("end");
  premium = false;
  cabinet.classList.remove("rainbow", "freeze");
  done();
}
export function playMovie(
  clip: Film,
  done: Action,
  player = lcdFilm,
  explicit = false,
) {
  if (!clip) return;
  if (motion.matches && player === lcdFilm && !explicit) {
    chime(clip);
    return;
  }
  endMovie();
  film = player;
  const current = () => done();
  film.onended =
    film.onerror =
    film.onclick =
      () => {
        if (finish === current) endMovie();
      };
  finish = current;
  const track = filmTracks[clip];
  if (track)
    film.onplaying = () => syncFilmTrack(film, () => finish === current, track);
  premium = clip === "premium" || clip === "countdown";
  if (premium) cabinet.classList.add("freeze");
  else if (!track && !clip.startsWith("stage-")) chime(clip);
  if (scores[clip]) scoreMovie(scores[clip]);
  film.hidden = false;
  film.src = asset("assets/" + clip + ".mp4");
  cabinet.classList.toggle(
    "rainbow",
    player === lcdFilm &&
      [
        "bonus",
        "blue",
        "premium",
        "countdown",
        "episode",
        "double",
        "legend",
      ].includes(clip),
  );
  watchdog = setTimeout(
    endMovie,
    clip === "opening" || clip === "finale"
      ? 21000
      : premium || track
        ? 14500
        : 8000,
  );
  film.play().catch(() => {
    if (finish === current && !suspended) endMovie();
  });
}
