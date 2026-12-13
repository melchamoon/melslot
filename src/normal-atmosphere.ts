import type { screenPlace } from "./story.ts";

// The stills and camera share a 1152×648 drawing plane. Trace the bulbs
// in order up the near edge, over the tilted mirror and down the far edge.
const bulbs = [
  [164, 448],
  [164, 377],
  [164, 306],
  [164, 235],
  [164, 164],
  [164, 92],
  [234, 102],
  [298, 111],
  [357, 121],
  [415, 130],
  [415, 192],
  [415, 252],
  [415, 313],
  [415, 373],
  [415, 435],
] as const;

interface Accent {
  name: string;
  x?: number;
  y?: number;
  delay?: number;
}

const details = {
  night: [
    "evening-cloud",
    "distant-swift",
    "trailing-swift",
    "sun-dust",
    "brass-glint",
  ],
  arcade: [
    "street-headlights",
    "street-reflection",
    "awning-drip",
    "road-ripple",
    "shop-glass",
  ],
  duo: ["cabinet-wash", "cabinet-grille", "arcade-lamp", "arcade-dust"],
  final: ["wing-light", "stage-haze", "loft-dust", "loft-dust-near"],
  "night-park": [
    "lantern-pool",
    "park-leaf",
    "park-leaf-near",
    "park-firefly",
    "park-firefly-far",
  ],
  "green-room": ["mirror-sheen", "doorway-shadow", "dressing-bottle"],
} satisfies Record<ReturnType<typeof screenPlace>, string[]>;

function isPlace(place: string): place is keyof typeof details {
  return Object.hasOwn(details, place);
}

export function sceneryAt(place: string): Accent[] {
  if (!isPlace(place)) return [];
  const accents: Accent[] = details[place].map((name) => ({ name }));
  if (place === "green-room") {
    for (const [index, [x, y]] of bulbs.entries()) {
      accents.push({ name: "mirror-bulb", x, y, delay: -3.45 + index * 0.19 });
    }
  }
  return accents;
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
  for (const { name, x, y, delay } of accents) {
    const detail = document.createElement("div");
    detail.className = name;
    if (x !== undefined) detail.style.left = (100 * x) / 1152 + "%";
    if (y !== undefined) detail.style.top = (100 * y) / 648 + "%";
    if (delay !== undefined) detail.style.animationDelay = delay + "s";
    scene.append(detail);
  }
  deck.append(scene);
}
