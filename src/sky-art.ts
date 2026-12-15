import { asset } from "./files.ts";

let prism: HTMLImageElement | undefined;
let prepared = false;

export function prepareSkyArt() {
  if (prepared) return;
  prepared = true;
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
