import { asset } from "./files.ts";

const layers = new Map<number | "prism", HTMLImageElement>();
let prepared = false;

export function prepareSkyArt() {
  if (prepared) return;
  prepared = true;
  for (const key of [50, 100, 200, 300, "prism"] as const) {
    const layer = new Image();
    layer.alt = "";
    layer.fetchPriority = "low";
    layer.src = asset(
      key === "prism" ? "assets/sky-prism.webp" : `assets/sky-plus-${key}.webp`,
    );
    // A late image must never replace the text during an active reveal.
    void layer.decode().then(
      () => layers.set(key, layer),
      () => {},
    );
  }
}

export const skyArt = (key: number | "prism") => layers.get(key);
