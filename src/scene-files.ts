import { nextParody, type ParodyId } from "./engine/parody.ts";
import { approachingShrine } from "./engine/shrine.ts";
import type { GameState } from "./engine/types.ts";
import library from "./parody/library.json" with { type: "json" };
import { planScenes, type SceneFiles } from "./scene-loading.ts";

export const shrineFiles = {
  pictures: { house: "assets/shrine.webp", mel: "assets/shrine-miko.webp" },
};
const parodyFonts = ["KitDela", "KitDot", "KitRock"];
export function parodyFiles(id: ParodyId) {
  return {
    pictures: library[id].img,
    fonts: parodyFonts,
    audio: "audio/" + id + ".parody",
  };
}

// Add a selector in priority order. Use the same descriptors for rendering.
const selectors: ((s: GameState) => SceneFiles | undefined)[] = [
  (s) => (approachingShrine(s) ? shrineFiles : undefined),
  (s) => {
    const id = nextParody(s);
    return id && parodyFiles(id);
  },
];

export function upcoming(s: GameState) {
  return selectors
    .map((select) => select(s))
    .filter((files) => files !== undefined);
}

let previous: SceneFiles[] = [];
let previousSound = false;
export function anticipate(s: GameState, audible: boolean) {
  if (globalThis.melslotFiles) return;
  const scenes = upcoming(s);
  if (
    previousSound === audible &&
    scenes.length === previous.length &&
    scenes.every(
      ({ pictures, audio, fonts }, i) =>
        pictures === previous[i].pictures &&
        audio === previous[i].audio &&
        fonts === previous[i].fonts,
    )
  )
    return;
  previous = scenes;
  previousSound = audible;
  planScenes(scenes, audible);
}
