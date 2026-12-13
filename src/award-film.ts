import type { Clip } from "./engine/types.ts";
import { asset } from "./files.ts";

const reduce = matchMedia("(prefers-reduced-motion: reduce)");
let pending: ReturnType<typeof setTimeout> | undefined;
let film: HTMLVideoElement | undefined;

// A decorative, silent background only. In particular, do not use the
// modal movie player: the stop buttons and the wager are already live.
function stopFilm() {
  clearTimeout(pending);
  if (!film) return;
  film.onended = film.onplaying = film.onerror = null;
  film.pause();
  film.removeAttribute("src");
  film.load();
  film.remove();
  film = undefined;
}
export function dismissAwardFilm() {
  clearTimeout(pending);
  if (!film) return;
  film.pause();
}

export function clearAwardFilm() {
  stopFilm();
  document.removeEventListener("visibilitychange", stopFilm);
  reduce.removeEventListener("change", stopFilm);
}
export function queueAwardFilm(award: HTMLElement, clip: Clip | "wagakki") {
  clearAwardFilm();
  if (reduce.matches || document.hidden || award.closest("[data-calm]")) return;
  document.addEventListener("visibilitychange", stopFilm);
  reduce.addEventListener("change", stopFilm);
  pending = setTimeout(() => {
    if (
      award.hidden ||
      award.closest("[data-calm]") ||
      document.querySelector("dialog[open]")
    )
      return;
    const video = document.createElement("video");
    film = video;
    video.muted = true;
    video.playsInline = true;
    video.setAttribute("aria-hidden", "true");
    video.onplaying = () => {
      if (video === film) video.classList.add("ready");
    };
    const stop = () => {
      if (video === film) stopFilm();
    };
    video.onerror = stop;
    video.onended = () => {
      if (video !== film) return;
      video.classList.remove("ready");
      pending = setTimeout(stop, 220);
    };
    award.append(video);
    video.src = asset("assets/" + clip + ".mp4");
    video.play().catch(stop);
  }, 1500);
}
