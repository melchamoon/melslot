import type { screenPlace } from "./story.ts";

const details = {
  night: ["school-cloud"],
  arcade: ["prize-glass", "game-screen-glow"],
  duo: ["cabinet-wash", "cabinet-grille", "arcade-lamp", "arcade-dust"],
  walk: ["walk-cloud"],
  diner: ["diner-glow"],
  instruments: ["instrument-glow"],
  records: ["record-glow"],
  store: ["store-glow"],
  river: ["river-wind"],
  outing: ["outing-cloud"],
  "night-park": [
    "lantern-pool",
    "park-leaf",
    "park-leaf-near",
    "park-firefly",
    "park-firefly-far",
  ],
  "training-room": [
    "room-curtain",
    "window-dust",
    "window-dust-far",
    "cymbal-gleam",
    "string-gleam",
  ],
} satisfies Record<ReturnType<typeof screenPlace>, string[]>;

function isPlace(place: string): place is keyof typeof details {
  return Object.hasOwn(details, place);
}

export function sceneryAt(place: string) {
  return isPlace(place) ? details[place] : [];
}

// Only the visible place is input here. Keep the exact same animation
// timelines across lever pulls, reel stops, conversations and menu visits.
export function showAtmosphere(deck: HTMLElement, place?: string) {
  const previous = deck.querySelector<HTMLElement>(".normal-atmosphere");
  if (previous?.dataset.place === place) return;
  previous?.remove();
  if (!place) return;
  const accents = sceneryAt(place);
  if (!accents.length) return;
  const scene = document.createElement("div");
  scene.className = "normal-atmosphere";
  scene.dataset.place = place;
  scene.setAttribute("aria-hidden", "true");
  for (const name of accents) {
    const detail = document.createElement("div");
    detail.className = name;
    scene.append(detail);
  }
  deck.append(scene);
}
