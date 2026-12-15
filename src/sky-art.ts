import { asset } from "./files.ts";

let prism: HTMLImageElement | undefined;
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
  const image = new Image();
  image.alt = "";
  image.fetchPriority = "low";
  image.src = asset("assets/sky-prism.webp");
  void image.decode().then(
    () => {
      prism = image;
    },
    () => {},
  );
}

export const skyPrism = () => prism;
