import {
  faceShade,
  maps,
  type ConcertMap,
  type ConcertShot,
} from "./concert-map.ts";
import type { GameState } from "./engine/types.ts";
import { foil } from "./concert-foil.ts";
import { audience } from "./front-row.ts";
import "./styles/concert.css";

function reflection(name: string, path: string) {
  return `<path class="${name}" d="${path}" pathLength="1"/>`;
}

function stage(shot: ConcertShot) {
  const map: ConcertMap = maps[shot];
  const plane = document.createElement("div");
  plane.className = "concert-plane";
  plane.dataset.shot = shot;
  const rig = document.createElement("div");
  rig.className = "concert-rig";
  rig.style.maskImage = faceShade(shot);
  for (const [x, y, angle] of map.lamps) {
    const lamp = document.createElement("i");
    lamp.className = "concert-lamp";
    lamp.style.left = (x * 100) / 1152 + "%";
    lamp.style.top = (y * 100) / 648 + "%";
    lamp.style.setProperty("--aim", angle + "deg");
    rig.append(lamp);
  }
  const shine = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  shine.setAttribute("class", "concert-shine");
  shine.setAttribute("viewBox", "0 0 1152 648");
  shine.innerHTML =
    (map.brass ? reflection("concert-brass", map.brass) : "") +
    (map.frets ? reflection("concert-frets", map.frets) : "");
  rig.append(shine);
  plane.append(rig);
  return plane;
}

// A single audience stays in front of the camera cuts. Its timing depends
// only on the public set, never on roles, a future story or remaining games.
export function concert(deck: HTMLElement) {
  const house = document.createElement("div");
  house.className = "st-concert-house";
  house.setAttribute("aria-hidden", "true");
  let plane: HTMLElement | undefined;
  let current: ConcertShot | undefined;
  let enabled = false;

  function focus(shot: ConcertShot) {
    current = shot;
    if (!enabled) return;
    const next = stage(shot);
    if (plane) plane.replaceWith(next);
    else {
      house.append(next, audience());
      if (house.dataset.set === "st") house.append(foil());
      deck.append(house);
    }
    plane = next;
    house.dataset.shot = shot;
  }
  function clear() {
    house.remove();
    house.replaceChildren();
    plane = undefined;
  }
  return {
    focus,
    update(phase: GameState["phase"], animate: boolean) {
      if (house.dataset.set !== phase) house.dataset.set = phase;
      if (animate === enabled) return;
      enabled = animate;
      if (!enabled) clear();
      else if (current) focus(current);
    },
    clear,
  };
}
