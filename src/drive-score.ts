import type { DriveFrame } from "./drive-frame.ts";
import { awardAmountTier } from "./engine/award-amount.ts";
import { asset } from "./files.ts";
import { sizeAward } from "./sky-number.ts";

const finishes = { small: "diamond", medium: "gold", large: "prism" } as const;
const numerals = new Map<string, Promise<HTMLImageElement | undefined>>();

function numeralPath(
  finish: (typeof finishes)[keyof typeof finishes],
  glyph: string,
) {
  return `assets/drive-${finish}-${glyph === "＋" ? "plus" : glyph}.webp`;
}

export function prepareDriveNumerals() {
  if (numerals.size) return;
  for (const finish of Object.values(finishes)) {
    for (const glyph of "＋0123456789") {
      const path = numeralPath(finish, glyph);
      const image = new Image();
      image.alt = "";
      image.fetchPriority = "low";
      image.src = asset(path);
      numerals.set(
        path,
        image.decode().then(
          () => image,
          () => undefined,
        ),
      );
    }
  }
}

async function illustrate(figure: HTMLElement, digits: string, value: number) {
  prepareDriveNumerals();
  const finish = finishes[awardAmountTier(value)];
  const images = await Promise.all(
    Array.from(digits, (glyph) =>
      Promise.resolve(numerals.get(numeralPath(finish, glyph))),
    ),
  );
  if (images.some((image) => !image)) return;
  const run = document.createElement("span");
  run.className = "drive-glyphs";
  if (digits.startsWith("＋")) {
    const plus = images[0]!;
    run.style.setProperty(
      "--award-plus-aspect",
      String(plus.naturalWidth / plus.naturalHeight),
    );
  }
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
}

export function driveFigure(value: number, withPlus = false) {
  const digits = String(value);
  const figure = document.createElement("strong");
  figure.className = "drive-figure";
  if (withPlus) {
    const plus = document.createElement("span");
    plus.className = "drive-plus";
    plus.textContent = "＋";
    figure.append(plus, digits);
  } else figure.textContent = digits;
  void illustrate(figure, withPlus ? "＋" + digits : digits, value);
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
  amount.append(driveFigure(value, phase !== "finish"));
  sizeAward(score, String(value).length);
  score.append(amount);
  return score;
}
