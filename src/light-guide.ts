import { drawLightGuide } from "./light-guide-art.ts";
import "./styles/light-guide.css";

const showTime = 1360;
let active: HTMLDivElement | undefined;
let expires: ReturnType<typeof setTimeout> | undefined;
let motion: MediaQueryList | undefined;

export function clearLightGuide() {
  clearTimeout(expires);
  motion?.removeEventListener("change", clearLightGuide);
  active?.remove();
  active = undefined;
}

export function playLightGuide() {
  clearLightGuide();
  motion ??= matchMedia("(prefers-reduced-motion: reduce)");
  const lcd = document.querySelector(".lcd");
  if (motion.matches || !lcd) return;

  const plate = document.createElement("div");
  plate.className = "light-guide";
  plate.setAttribute("aria-hidden", "true");
  plate.style.setProperty("--guide-duration", showTime + "ms");
  drawLightGuide(plate);
  lcd.append(plate);
  motion.addEventListener("change", clearLightGuide);
  active = plate;
  expires = setTimeout(clearLightGuide, showTime);
}
