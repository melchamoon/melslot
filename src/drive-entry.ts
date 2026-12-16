import { element } from "./dom.ts";
import { driveEntryDuration } from "./guide-timing.ts";
import { sceneStill } from "./scene-still.ts";
import "./styles/gold-letters.css";
import "./styles/drive-entry.css";

export function driveEntry() {
  const lcd = element(".lcd");
  const entry = document.createElement("div");
  entry.id = "driveEntry";
  entry.setAttribute("role", "status");
  entry.style.setProperty("--entry", driveEntryDuration + "ms");
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const still = sceneStill(lcd);
    still.setAttribute("aria-hidden", "true");
    entry.append(still);
  }

  const burst = document.createElement("div");
  burst.className = "drive-sparks";
  burst.setAttribute("aria-hidden", "true");
  // Fixed angles and distances keep the burst independent of game RNG.
  for (let i = 0; i < 42; i++) {
    const ray = document.createElement("i");
    ray.style.setProperty("--angle", (i * 360) / 42 + "deg");
    ray.style.setProperty("--reach", 34 + ((i * 17) % 35) + "cqw");
    burst.append(ray);
  }
  const logo = document.createElement("strong");
  for (const text of ["DUAL", "DRIVE"]) {
    const word = document.createElement("span");
    word.className = "gold-letters";
    word.dataset.text = word.textContent = text;
    if (logo.childNodes.length) logo.append(" ");
    logo.append(word);
  }
  entry.append(burst, logo);
  lcd.append(entry);
  return entry;
}
