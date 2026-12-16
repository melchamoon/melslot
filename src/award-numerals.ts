import { asset } from "./files.ts";

const glyphs = new Map<string, HTMLImageElement>();
let prepared = false;

export function prepareAwardNumerals() {
  if (prepared) return;
  prepared = true;
  for (const character of "＋0123456789") {
    const image = new Image();
    const name = character === "＋" ? "plus" : character;
    if (character === "＋") image.className = "gain-plus";
    image.alt = "";
    image.fetchPriority = "low";
    image.src = asset(`assets/award-numeral-${name}.webp`);
    void image.decode().then(
      () => {
        image.style.setProperty("--glyph-width", String(image.naturalWidth));
        glyphs.set(character, image);
      },
      () => {},
    );
  }
}

// The caller keeps its text when any glyph is missing at reveal time.
export function awardNumerals(text: string): HTMLSpanElement | undefined {
  if (!text) return undefined;
  const run = document.createElement("span");
  run.className = "award-numerals";
  run.setAttribute("aria-hidden", "true");
  for (const character of text.replaceAll("+", "＋")) {
    const glyph = glyphs.get(character);
    if (!glyph) return undefined;
    run.append(glyph.cloneNode());
  }
  return run;
}
