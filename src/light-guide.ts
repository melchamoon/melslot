import { previewJackpot, stopAwardSound } from "./audio.ts";
import { drawLightGuide } from "./light-guide-art.ts";
import { guideDuration, type GuideTone } from "./guide-timing.ts";
import "./styles/light-guide.css";

interface Options {
  light?: boolean;
  tone?: GuideTone;
  onset?: number;
  silent?: boolean;
  duration?: number;
  onEnd?: () => void;
}
let active:
  | {
      plate: HTMLDivElement;
      onEnd?: () => void;
      stopDrawing?: () => void;
      stopPreview?: () => void;
    }
  | undefined;
let expires: ReturnType<typeof setTimeout> | undefined;
let motion: MediaQueryList | undefined;

export function clearLightGuide() {
  stopAwardSound();
  if (!active) return;
  const { plate, onEnd, stopDrawing, stopPreview } = active;
  active = undefined;
  stopPreview?.();
  stopDrawing?.();
  clearTimeout(expires);
  motion?.removeEventListener("change", clearLightGuide);
  plate.remove();
  onEnd?.();
}

export function playLightGuide({
  light = false,
  tone = "rainbow",
  onset,
  silent = false,
  duration = guideDuration,
  onEnd,
}: Options = {}) {
  clearLightGuide();
  motion ??= matchMedia("(prefers-reduced-motion: reduce)");
  const lcd = document.querySelector(".lcd");
  if (motion.matches || !lcd) return onEnd?.();

  // Live play owns a longer fanfare on the reel clock. Only a standalone
  // preview should own and fade a recording when the plate goes dark.
  const stopPreview =
    onset === undefined && !silent && tone === "rainbow"
      ? previewJackpot()
      : undefined;
  const plate = document.createElement("div");
  plate.className = "light-guide";
  plate.setAttribute("aria-hidden", "true");
  plate.style.setProperty("--guide-duration", duration + "ms");
  plate.dataset.tone = tone;
  const stopDrawing = drawLightGuide(plate, light, tone);
  if (onset !== undefined) {
    const elapsed = Math.max(0, performance.now() - onset);
    plate.style.animationDelay = -elapsed + "ms";
  }
  lcd.append(plate);
  motion.addEventListener("change", clearLightGuide);
  active = { plate, onEnd, stopDrawing, stopPreview };
  // Live play uses the reel clock, including its hidden-tab suspension.
  // Only the standalone preview owns an independent timeout.
  if (onset === undefined) expires = setTimeout(clearLightGuide, duration);
}
