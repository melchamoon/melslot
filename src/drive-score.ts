import type { DriveFrame } from "./drive-frame.ts";
import { asset } from "./files.ts";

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
  const peak = Math.min(
    (screen.width * 0.94) / rest.width,
    (screen.height * 0.86) / rest.height,
  );
  const wide = (factor: number) =>
    `translateY(${lift}px) scale(${peak * factor})`;
  amount.animate(
    [
      {
        offset: 0,
        transform: wide(0.24),
        easing: "cubic-bezier(.15,.85,.23,1)",
      },
      { offset: 0.17, transform: wide(1) },
      { offset: 0.25, transform: wide(0.85) },
      { offset: 0.33, transform: wide(0.99) },
      { offset: 0.41, transform: wide(0.87) },
      { offset: 0.49, transform: wide(0.97) },
      { offset: 0.57, transform: wide(0.9) },
      { offset: 0.63, transform: wide(0.94), easing: "ease-out" },
      { offset: 1, transform: "none" },
    ],
    { id: "drive-result", duration: 960 },
  );
}

export function driveScore(
  value: number,
  phase: DriveFrame["phase"],
  extended: boolean,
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
  if (phase === "payout") amount.textContent = digits + "枚";
  else {
    const figure = driveFigure(digits);
    amount.append(figure);
    if (phase === "finish") amount.append("枚");
    void illustrate(figure, digits).then(() => {
      if (amount.isConnected && animateResult?.()) playResult(amount);
    });
  }
  score.style.setProperty("--drive-digits", String(digits.length));
  if (extended) {
    const label = document.createElement("span");
    label.className = "drive-extension";
    label.textContent = "延長！";
    score.append(label, " ");
  }
  score.append(amount);
  return score;
}
