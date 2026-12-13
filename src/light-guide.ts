import { playAwardSound, stopAwardSound } from "./audio.ts";
import { drawLightGuide } from "./light-guide-art.ts";
import "./styles/light-guide.css";

const showTime = 3000;
interface Options {
  light?: boolean;
  shortFallback?: boolean;
  onEnd?: () => void;
}
let active: { plate: HTMLDivElement; onEnd?: () => void } | undefined;
let expires: ReturnType<typeof setTimeout> | undefined;
let motion: MediaQueryList | undefined;

export function clearLightGuide() {
  stopAwardSound();
  if (!active) return;
  const { plate, onEnd } = active;
  active = undefined;
  clearTimeout(expires);
  motion?.removeEventListener("change", clearLightGuide);
  plate.remove();
  onEnd?.();
}

export function playLightGuide({
  light = false,
  shortFallback = false,
  onEnd,
}: Options = {}) {
  clearLightGuide();
  motion ??= matchMedia("(prefers-reduced-motion: reduce)");
  const lcd = document.querySelector(".lcd");
  if (motion.matches || !lcd) {
    if (shortFallback) playAwardSound("bonus");
    return onEnd?.();
  }

  const plate = document.createElement("div");
  plate.className = "light-guide";
  plate.setAttribute("aria-hidden", "true");
  plate.style.setProperty("--guide-duration", showTime + "ms");
  drawLightGuide(plate, light);
  lcd.append(plate);
  motion.addEventListener("change", clearLightGuide);
  active = { plate, onEnd };
  playAwardSound("guide");
  expires = setTimeout(clearLightGuide, showTime);
}
