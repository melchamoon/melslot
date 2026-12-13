import { element } from "./dom.ts";
import { followFilm } from "./film-titles.ts";
import type { Flag, GameState } from "./engine/types.ts";
import { asset } from "./files.ts";

// A single silent demo on a fresh, untouched cabinet. The first gesture
// always goes through to the control below it, even during decoding.
export function showDemo(s: GameState, force: Flag | "") {
  if (
    s.games ||
    s.spin ||
    s.bet ||
    force ||
    s.moviesMode === "off" ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return;
  const screen = element(".lcd");
  const cancel = new AbortController();
  let video: HTMLVideoElement | null;
  let stopFollowing: ReturnType<typeof followFilm> = null;
  const cleanup = () => {
    cancel.abort();
    clearTimeout(timer);
    stopFollowing?.();
    stopFollowing = null;
    if (video) {
      video.pause();
      video.removeAttribute("src");
      video.load();
      video.remove();
      video = null;
    }
  };
  const timer = setTimeout(() => {
    if (document.hidden || element(HTMLDialogElement, "dialog").open)
      return cleanup();
    video = document.createElement("video");
    video.className = "attract";
    video.playsInline = true;
    video.defaultMuted = true;
    video.muted = true;
    video.setAttribute("aria-hidden", "true");
    video.hidden = true;
    video.src = asset("assets/opening.mp4");
    video.onplaying = () => {
      if (video) video.hidden = false;
    };
    video.onerror = video.onended = cleanup;
    screen.append(video);
    stopFollowing = followFilm(video, "opening");
    video.play().catch(cleanup);
  }, 15000);
  for (const type of [
    "pointerdown",
    "keydown",
    "click",
    "storage",
    "pagehide",
    "visibilitychange",
  ])
    window.addEventListener(type, cleanup, {
      capture: true,
      signal: cancel.signal,
    });
}
