import { playAwardSound, stopAwardSound } from "./audio.ts";
import { drawLightGuide } from "./light-guide-art.ts";
import "./styles/light-guide.css";

const showTime = 3000;
interface Options {
  light?: boolean;
  session?: boolean;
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
  session = false,
  shortFallback = false,
  onEnd,
}: Options = {}) {
  clearLightGuide();
  motion ??= matchMedia("(prefers-reduced-motion: reduce)");
  const lcd = document.querySelector(".lcd");
  if (motion.matches || !lcd) {
    if (shortFallback) playAwardSound(session ? "session" : "bonus");
    return onEnd?.();
  }

  const plate = document.createElement("div");
  plate.className = "light-guide";
  plate.setAttribute("aria-hidden", "true");
  plate.style.setProperty("--guide-duration", showTime + "ms");
  plate.dataset.tone = session ? "cyan" : "rainbow";
  drawLightGuide(plate, light, session);
  lcd.append(plate);
  motion.addEventListener("change", clearLightGuide);
  active = { plate, onEnd };
  playAwardSound(session ? "session" : "guide");
  expires = setTimeout(clearLightGuide, showTime);
}
