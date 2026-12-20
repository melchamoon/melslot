import { releaseVideo } from "./background-video.ts";
import { $ } from "./dom.ts";
import { asset } from "./files.ts";
import "./styles/finale-loop.css";

// The wide shot from behind the pair follows the close-up finale. It loops
// silently under the remaining finale games and is never part of the save.
const deck = $("backdrop");
let loop: HTMLVideoElement | null = null;
let broken = false;

export function finaleLoop(visible: boolean, paused: boolean) {
  if (!visible) {
    if (loop) releaseVideo(loop);
    loop = null;
    broken = false;
    return undefined;
  }
  // A missing codec keeps the matching still of the LCD background.
  if (broken) return undefined;
  if (!loop) {
    const video = document.createElement("video");
    video.defaultMuted = true;
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = "auto";
    video.setAttribute("aria-hidden", "true");
    video.className = "finaleLoop";
    video.onerror = () => {
      if (loop !== video) return;
      releaseVideo(video);
      loop = null;
      broken = true;
    };
    video.src = asset("assets/finale-loop.mp4");
    deck.append(video);
    loop = video;
  }
  if (paused) loop.pause();
  else if (loop.paused) loop.play().catch(() => {});
  return loop;
}
