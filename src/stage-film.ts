import { $ } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { asset } from "./files.ts";
import { beat } from "./audio.ts";
import { place } from "./story.ts";
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

// The camera follows the part being played. During a solo or the last
// measures, show both players on stage together. Remain on the illustrated
// backgrounds when moving pictures have been turned down.
function camera(s: GameState) {
  if (s.moviesMode !== "all" || s.attack || s.legend || reduced.matches)
    return undefined;
  switch (s.mode) {
    case "normal": {
      if (s.cue) return s.cue.track;
      const where = place(s);
      if (s.since % 100 >= 51 && where === "practice") return "drum";
      if (s.since % 100 >= 51 && where === "frets") return "guitar";
      if (where === "final") return "duo";
      break;
    }
    case "cz":
      return s.left > 4 ? "drum" : "duo";
    case "extra":
      return s.left > 4 ? "guitar" : "duo";
    case "rush":
      return s.hold || s.left <= 5 ? "duo" : s.track;
    case "bonus":
      if (s.left > 0)
        return s.left < 45 || s.bonusType === "double" ? "duo" : s.track;
  }
  return undefined;
}

// Eight beats, rendered at 120 BPM. Align the notes with the current
// soundtrack on entry and correct long-term drift at most once a second.
let view: string | null | undefined,
  film: HTMLVideoElement | null,
  timer: ReturnType<typeof setInterval> | null,
  lastState: GameState,
  covered = false;
const seconds = (s: GameState) => (((beat(s).phase % 8) + 8) % 8) * 0.5;
function align() {
  if (!film || film.readyState < 2 || film.seeking || film.paused) return;
  const target = seconds(lastState);
  const error = ((target - film.currentTime + 6) % 4) - 2;
  if (Math.abs(error) > 0.145) film.currentTime = target;
}
function clear() {
  if (timer !== null) clearInterval(timer);
  if (film) {
    film.onplaying = film.onerror = null;
    film.pause();
    film.removeAttribute("src");
    film.load();
    film.remove();
  }
  view = film = null;
}

export function stageFilm(s: GameState, busy: boolean) {
  lastState = s;
  covered = busy;
  const next = busy || document.hidden ? null : camera(s);
  if (!next) {
    if (view) clear();
    return;
  }
  const rate = 500 / beat(s).ms;
  if (next === view) {
    if (film && film.playbackRate !== rate) film.playbackRate = rate;
    return;
  }
  clear();
  view = next;
  const video = document.createElement("video");
  film = video;
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.defaultPlaybackRate = video.playbackRate = rate;
  video.setAttribute("aria-hidden", "true");
  video.className = "stageFilm";
  video.dataset.angle = next;
  video.onplaying = () => {
    if (film !== video) return;
    video.classList.add("ready");
    if (timer === null) {
      align();
      timer = setInterval(align, 1200);
    }
  };
  function fallback() {
    if (film !== video) return;
    clear();
    // Do not keep decoding a broken movie on every WAIT timer tick.
    view = next;
  }
  video.onerror = fallback;
  const deck = $("backdrop");
  deck.append(video);
  timer = null;
  video.src = asset("assets/stage-" + next + ".mp4");
  video.play().catch(fallback);
}
reduced.addEventListener("change", () => {
  if (lastState) stageFilm(lastState, covered);
});
