import { $ } from "./dom.ts";
import { asset } from "./files.ts";

// Background clips own their element. Release its decoder before it leaves.
export function releaseVideo(video: HTMLVideoElement) {
  video.onplaying = video.onended = video.onerror = null;
  video.pause();
  video.removeAttribute("src");
  video.load();
  video.remove();
}

// A silent loop behind the game that is never part of the save. Its frame
// zero is also the LCD still, so a slow load, a missing codec or a reload
// shows the same picture.
export function backgroundLoop(name: string, path: string) {
  let loop: HTMLVideoElement | null = null;
  let broken = false;
  return (visible: boolean, paused: boolean) => {
    if (!visible) {
      if (loop) releaseVideo(loop);
      loop = null;
      broken = false;
      return undefined;
    }
    if (broken) return undefined;
    if (!loop) {
      const video = document.createElement("video");
      video.defaultMuted = true;
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = "auto";
      video.setAttribute("aria-hidden", "true");
      video.className = name;
      video.onerror = () => {
        if (loop !== video) return;
        releaseVideo(video);
        loop = null;
        broken = true;
      };
      video.src = asset(path);
      $("backdrop").append(video);
      loop = video;
    }
    if (paused) loop.pause();
    else if (loop.paused) loop.play().catch(() => {});
    return loop;
  };
}
