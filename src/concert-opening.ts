import { concertOrder, faceShade } from "./concert-map.ts";
import type { GameState } from "./engine/types.ts";
import "./styles/concert-opening.css";

// Foil is released at the sides of the house, outside the performers' faces.
// The same fixed pattern is used irrespective of the draw, with no game RNG.
export function foil() {
  const fall = document.createElement("div");
  fall.className = "concert-foil";
  for (let i = 0; i < 16; i++) {
    const sheet = document.createElement("i");
    const side = i % 2 ? 1 : -1;
    const inset = 0.8 + ((i * 7) % 17);
    sheet.style.left = (side === -1 ? inset : 100 - inset) + "%";
    sheet.style.setProperty("--shift", side * (2 + (i % 6)) + "cqw");
    sheet.style.setProperty("--turn", side * (164 + i * 19) + "deg");
    sheet.style.setProperty("--drop", ((i * 0.39 + 1.6) % 5) + "s");
    sheet.style.setProperty("--lead", ((i * 91) % 230) + "ms");
    fall.append(sheet);
  }
  return fall;
}

// Use the lower edge of the title as the axis of the spotlight sweep.
// In the encore the curtains part to let a volley of foil through instead.
export function overture(s: GameState, lcd: HTMLElement) {
  const { phase } = s;
  const stage = document.createElement("div");
  stage.className = "concert-overture";
  stage.setAttribute("aria-hidden", "true");
  if (phase === "st") stage.append(foil());
  else {
    // The sweeping lights are children of a stationary mask. The face is
    // shielded even as a spotlight or the leading edge of a wipe crosses it.
    const rig = lcd.querySelector<HTMLElement>(".concert-rig");
    stage.style.setProperty(
      "--dark-faces",
      rig?.style.maskImage || faceShade(concertOrder(s.track, false)[0]),
    );
    const arc = phase === "intro" ? 260 : 15;
    const line = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    line.setAttribute("viewBox", "0 0 1152 310");
    // The status region's text must consist entirely of the spoken title.
    for (const edge of ["left", "right"]) {
      const bank = document.createElementNS("http://www.w3.org/2000/svg", "g");
      if (edge === "right")
        bank.setAttribute("transform", "translate(1152 0) scale(-1 1)");
      for (const d of [
        `M-21 18 Q${arc} 229 742 82 T1280 -70`,
        `M-12 9 Q${arc} 259 739 89 T1280 -70`,
      ]) {
        const path = document.createElementNS(
          "http://www.w3.org/2000/svg",
          "path",
        );
        path.setAttribute("pathLength", "1");
        path.setAttribute("d", d);
        bank.append(path);
      }
      line.append(bank);
    }
    stage.append(line);
  }
  return stage;
}
