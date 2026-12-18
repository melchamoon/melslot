import { previewJackpot } from "./audio.ts";
import { drawLightGuide } from "./light-guide-art.ts";
export { prepareLightGuide } from "./light-guide-art.ts";
import { guideDuration, type GuideTone } from "./guide-timing.ts";
import "./styles/light-guide.css";

interface Options {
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

export function clearLightGuide() {
  if (!active) return;
  const { plate, onEnd, stopDrawing, stopPreview } = active;
  active = undefined;
  stopPreview?.();
  stopDrawing?.();
  clearTimeout(expires);
  plate.remove();
  onEnd?.();
}

export function playLightGuide({
  tone = "rainbow",
  onset,
  silent = false,
  duration = guideDuration,
  onEnd,
}: Options = {}) {
  clearLightGuide();
  const lcd = document.querySelector(".lcd");
  if (!lcd) return onEnd?.();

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
  // Round to complete 12 Hz cycles, with both halves longer than a
  // 30 fps video frame even on the shorter seven reveals.
  plate.style.setProperty(
    "--guide-pulses",
    String(Math.round((duration / 1000) * 12)),
  );
  plate.dataset.tone = tone;
  const stopDrawing = drawLightGuide(plate, tone);
  if (onset !== undefined) {
    const elapsed = Math.max(0, performance.now() - onset);
    plate.style.animationDelay = -elapsed + "ms";
  }
  lcd.append(plate);
  active = { plate, onEnd, stopDrawing, stopPreview };
  // Live play uses the reel clock, including its hidden-tab suspension.
  // Only the standalone preview owns an independent timeout.
  if (onset === undefined) expires = setTimeout(clearLightGuide, duration);
}
