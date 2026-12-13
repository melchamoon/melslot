import { faceShade, type ConcertShot } from "./concert-map.ts";
import {
  followSpots,
  instrument,
  reflection,
  type LastBeat,
} from "./st-last.ts";
import "./styles/st-last.css";

function fixture(shot: ConcertShot, close: boolean) {
  const light = document.createElement("div");
  light.id = "stEnding";
  light.setAttribute("aria-hidden", "true");
  light.style.maskImage = faceShade(shot);
  const spots = [document.createElement("i"), document.createElement("i")];
  light.append(...spots);
  if (close) {
    const { x, y, trace } = instrument(shot);
    const metal = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    metal.setAttribute("viewBox", "0 0 1152 648");
    metal.innerHTML = '<path pathLength="1" d="' + trace + '"/>';
    light.style.setProperty("--metal-x", (100 * x) / 1152 + "%");
    light.style.setProperty("--metal-y", (100 * y) / 648 + "%");
    light.append(metal);
  }
  return { light, spots };
}

export function lastLights(deck: HTMLElement) {
  let rig: ReturnType<typeof fixture> | undefined;
  let previous: LastBeat | undefined;
  let shot: ConcertShot | undefined;

  function clear() {
    rig?.light.remove();
    rig = undefined;
    previous = undefined;
  }

  function update(cue?: LastBeat) {
    if (!cue) return clear();
    const plane = deck.querySelector(".st-concert-house > .concert-plane");
    // A late image decode may not have attached a camera yet.
    if (!plane || !shot) {
      previous = cue;
      return;
    }
    if (rig?.light.parentElement !== plane || previous?.style !== cue.style) {
      clear();
      rig = fixture(shot, cue.style === "close");
      plane.append(rig.light);
    }
    if (!rig || (cue.stage === previous?.stage && cue.beat === previous.beat))
      return;
    const { light, spots } = rig;
    light.dataset.style = cue.style;
    light.dataset.stage = cue.stage;
    light.dataset.beat = cue.beat;
    light.style.setProperty("--focus", String(cue.focus));
    const stroke = reflection(previous, cue);
    if (stroke) light.dataset.stroke = stroke;
    else if (cue.beat !== "rest") delete light.dataset.stroke;
    followSpots(shot, cue).forEach(({ originX, originY, height, tilt }, i) => {
      const spot = spots[i];
      spot.style.left = (100 * originX) / 1152 + "%";
      spot.style.top = (100 * originY) / 648 + "%";
      spot.style.height = (100 * height) / 648 + "%";
      spot.style.setProperty("--tilt", tilt + "rad");
    });
    previous = cue;
  }

  return {
    update,
    focus(next: ConcertShot) {
      const reframe = !!rig;
      shot = next;
      update(previous);
      // Match the camera dissolve. A new lamp must not expose the next
      // plate's instrument position on the outgoing photograph.
      if (reframe) rig?.light.setAttribute("data-reframe", "");
    },
    clear,
  };
}
