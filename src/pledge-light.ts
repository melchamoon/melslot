import { element } from "./dom.ts";
import "./styles/pledge.css";

const screen = element(".lcd");
const words = element(".lyric", screen);

// Above the picture of the moment, below the bubble.
export function behindWords(light: HTMLElement) {
  words.before(light);
}

// Soft beads rise from the left reel for the cherry, and from the whole
// width under the vow or behind a line that is being said. Fixed fractions keep
// the faces clear every time.
export function rise(kind: "omen" | "vow" | "line") {
  const light = document.createElement("div");
  light.className = "pledge-light";
  light.dataset.kind = kind;
  light.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 34; i++) {
    const t = (i * 0.61803) % 1;
    const bead = document.createElement("i");
    bead.style.width = 1.5 + 3.4 * ((i * 0.37) % 1) + "cqw";
    bead.style.left = (kind === "omen" ? 8 + 18 * t : 3 + 94 * t) + "%";
    bead.style.setProperty(
      "--drift",
      (kind === "omen" ? 2 + 46 * ((i * 0.29) % 1) : 8 * (t - 0.5)) + "cqw",
    );
    bead.style.setProperty("--rise", -(14 + ((i * 7) % 5) * 7) + "cqw");
    bead.style.animationDelay = ((i * 43) % 330) + "ms";
    bead.style.animationDuration = 760 + 540 * t + "ms";
    light.append(bead);
  }
  // The glow behind the beads outlasts the last of them.
  light.onanimationend = ({ target }) => {
    if (target === light) light.remove();
  };
  screen.querySelector(".pledge-light")?.remove();
  if (kind === "line") behindWords(light);
  else screen.append(light);
}
