import type { DriveFrame } from "./drive-frame.ts";
import { asset } from "./files.ts";
import {
  skyPulseDurationMs,
  skyPulsePeriodMs,
  skyPulsePixels,
} from "./sky-number.ts";

const prism = new Map<string, Promise<HTMLImageElement | undefined>>();

export function prepareDriveNumerals() {
  if (prism.size) return;
  for (const glyph of "＋0123456789") {
    const image = new Image();
    image.alt = "";
    image.fetchPriority = "low";
    const name = glyph === "＋" ? "plus" : glyph;
    image.src = asset(`assets/drive-prism-${name}.webp`);
    prism.set(
      glyph,
      image.decode().then(
        () => image,
        () => undefined,
      ),
    );
  }
}

async function illustrate(figure: HTMLElement, digits: string) {
  prepareDriveNumerals();
  const images = await Promise.all(
    Array.from(digits, (glyph) => Promise.resolve(prism.get(glyph))),
  );
  if (images.some((image) => !image)) return;
  const parts = Array.from(digits, (glyph, i) => {
    const part = document.createElement("span");
    part.textContent = glyph;
    if (glyph === "＋") part.className = "drive-plus";
    part.style.setProperty("--glyph-width", String(images[i]!.naturalWidth));
    part.style.setProperty("--glyph-index", String(i));
    part.append(images[i]!.cloneNode());
    return part;
  });
  figure.replaceChildren(...parts);
  figure.setAttribute("data-prism", "");
}

function driveFigure(digits: string) {
  const figure = document.createElement("strong");
  figure.className = "drive-figure";
  if (digits.startsWith("＋")) {
    const plus = document.createElement("span");
    plus.className = "drive-plus";
    plus.textContent = "＋";
    figure.append(plus, digits.slice(1));
  } else figure.textContent = digits;
  return figure;
}

function playResult(amount: HTMLElement) {
  const screen = amount.closest(".lcd")!.getBoundingClientRect();
  const rest = amount.getBoundingClientRect();
  const lift = screen.y + (screen.height - rest.height) / 2 - rest.y;
  const duration = 960;
  const rise = 163;
  const overfill = 1.025;
  const peak = Math.min(
    (screen.width * overfill) / rest.width,
    (screen.height * overfill) / rest.height,
  );
  const wide = (scale: number) => `translateY(${lift}px) scale(${scale})`;
  const trough = Math.max(
    peak * 0.75,
    peak - (2 * skyPulsePixels) / rest.width,
  );
  const halfCycles = Math.round((2 * skyPulseDurationMs) / skyPulsePeriodMs);
  const pulse = Array.from({ length: halfCycles + 1 }, (_, index) => ({
    offset: (rise + (index * skyPulsePeriodMs) / 2) / duration,
    transform: wide(index % 2 ? trough : peak),
    easing: index === halfCycles ? "ease-out" : "ease-in-out",
  }));
  amount.animate(
    [
      {
        offset: 0,
        transform: wide(peak * 0.24),
        easing: "cubic-bezier(.15,.85,.23,1)",
      },
      ...pulse,
      { offset: 1, transform: "none" },
    ],
    { id: "drive-result", duration },
  );
}

export function driveScore(
  value: number,
  phase: DriveFrame["phase"],
  animateResult?: () => boolean,
) {
  const score = document.createElement("div");
  score.id = "driveScore";
  score.dataset.phase = phase;
  // The existing live region announces the engine's settled amount.
  score.setAttribute("aria-hidden", "true");
  const amount = document.createElement("span");
  amount.className = "drive-amount";
  const digits = (phase === "finish" ? "" : "＋") + String(value);
  const figure = driveFigure(digits);
  amount.append(figure);
  if (phase === "finish") {
    const unit = document.createElement("span");
    unit.className = "drive-unit";
    unit.textContent = "枚";
    amount.append(unit);
  }
  void illustrate(figure, digits).then(() => {
    if (amount.isConnected && animateResult?.()) playResult(amount);
  });
  score.style.setProperty("--drive-digits", String(digits.length));
  score.append(amount);
  return score;
}
