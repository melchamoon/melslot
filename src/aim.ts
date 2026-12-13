import { $ } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { asset } from "./files.ts";
import { symbols } from "./engine/game.ts";
import { chime, speak } from "./audio.ts";
const panel = $("aim");
const cue = $("target");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
let clip: HTMLVideoElement | null;
function symbolAtReach(s: GameState) {
  const stops = s.spin?.stopped;
  if (!stops || stops.length !== 2) return -1;
  const id = s.centers[stops[0]];
  if (id !== s.centers[stops[1]] || (id !== 0 && id !== 3 && id !== 7))
    return -1;
  return id;
}
export function showReach(s: GameState) {
  const id = s.moviesMode === "off" || s.spin?.lock ? -1 : symbolAtReach(s);
  if (id === -1) {
    if (clip) {
      clip.pause();
      clip.remove();
      clip = null;
    }
    panel.hidden = true;
    return false;
  }
  if (!panel.hidden) return true;
  panel.hidden = false;
  cue.src = asset("assets/reels/" + symbols[id] + ".png");
  cue.alt = { 0: "赤7", 3: "青7", 7: "金7" }[id];
  chime("aim");
  void speak({ 0: "aimRed", 3: "aimBlue", 7: "aimGold" }[id]);
  if (!motion.matches && s.moviesMode === "all") {
    clip = document.createElement("video");
    clip.playsInline = true;
    clip.muted = true;
    clip.setAttribute("aria-hidden", "true");
    clip.src = asset("assets/aim.mp4");
    panel.prepend(clip);
    clip.play().catch(() => {});
  }
  return true;
}
