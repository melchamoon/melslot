import { asset } from "./files.ts";

let prepared = false;

export function prepareSkyArt(layer: HTMLElement) {
  if (prepared) return;
  prepared = true;
  for (const sky of ["day", "sunset", "night"]) {
    const background = new Image();
    background.fetchPriority = "low";
    background.src = asset(`assets/sky-background-${sky}.webp`);
    layer.style.setProperty("--sky-" + sky, `url("${background.src}")`);
  }
}
