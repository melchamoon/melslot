import { sceneryAt } from "./normal-atmosphere.ts";
import type { screenPlace } from "./story.ts";

const arrivals = {
  night: "school",
  arcade: "arcade",
  duo: "pair",
  walk: "walk",
  diner: "diner",
  instruments: "instruments",
  records: "records",
  store: "store",
  river: "river",
  outing: "outing",
  "night-park": "lantern",
  "green-room": "mirror",
} as const satisfies Record<ReturnType<typeof screenPlace>, string>;

function hasArrival(location: string): location is keyof typeof arrivals {
  return Object.hasOwn(arrivals, location);
}

// Only use the scene being painted. No draw, character cue or future result
// can change the movement or the colour of the cut.
export function wipeFor(kind?: string, location = "") {
  if (kind === "practice") return "sticks";
  if (kind === "next") return "strings";
  if (kind === "green-room" || kind === "night-park") return arrivals[kind];
  return kind === "place" && hasArrival(location)
    ? arrivals[location]
    : undefined;
}

export function dressCut(cut: HTMLElement, location?: string) {
  const wipe = wipeFor(cut.dataset.cut, location);
  if (!wipe) return;

  cut.dataset.wipe = wipe;
  const layer = document.createElement("div");
  layer.className = "stage-wipe";
  if (wipe === "sticks") {
    layer.append(document.createElement("i"), document.createElement("i"));
  } else if (wipe === "mirror") {
    // Trace the same sockets as the ambient camera, without restarting it.
    let delay = 165;
    for (const { name, x, y } of sceneryAt("green-room")) {
      if (name !== "mirror-bulb" || x === undefined || y === undefined)
        continue;
      const bulb = document.createElement("i");
      bulb.style.left = (100 * x) / 1152 + "%";
      bulb.style.top = (100 * y) / 648 + "%";
      bulb.style.animationDelay = delay + "ms";
      layer.append(bulb);
      delay += 43;
    }
  }
  cut.append(layer);
}
