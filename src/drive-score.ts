import type { DriveFrame } from "./drive-frame.ts";
import { asset } from "./files.ts";
import { sizeAward } from "./sky-number.ts";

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
  const run = document.createElement("span");
  run.className = "drive-glyphs";
  const parts = Array.from(digits, (glyph, i) => {
    const part = document.createElement("span");
    part.textContent = glyph;
    if (glyph === "＋") part.className = "drive-plus";
    part.style.setProperty("--glyph-index", String(i));
    part.append(images[i]!.cloneNode());
    return part;
  });
  run.append(...parts);
  figure.replaceChildren(run);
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

export function driveScore(value: number, phase: DriveFrame["phase"]) {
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
  void illustrate(figure, digits);
  sizeAward(score, String(value).length);
  score.append(amount);
  return score;
}
