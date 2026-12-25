import { parts, stLampParts } from "./engine/st-lamps.ts";
import { symbolSource } from "./symbols.ts";

const colors = ["#46caff", "#ff4269", "#4cff9c", "#cc71ff", "#ffcd40"];
const ink = "#190b30";
const vMark = "M-37 -24H-15L0 9 15 -24H37L10 29H-10Z";
const wMark =
  "M-46 -27H-25L-18 6 -8 -25H8L18 6 25 -27H46L28 29H10L0 1 -10 29H-28Z";
const shield = "M37 59L76 50 115 59 107 98 76 120 45 98Z";
let uid = 0;

function path(d: string, fill: string, stroke = "none", width = 0) {
  return `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round"/>`;
}
function circle(r: number, fill: string, stroke = "none", width = 0) {
  return `<circle cx="50" cy="50" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
}
function svg(body: string, name: string) {
  return `<svg class="${name}" viewBox="0 0 100 100" overflow="visible" aria-hidden="true">${body}</svg>`;
}
function glyph(d: string, transform: string, fill: string, stroke: string) {
  return `<g transform="${transform}">${path(d, stroke, stroke, 11)}${path(d, fill)}</g>`;
}

// Both the fixed lamp and the flying reward use the same proportions and art.
export function drawLamp(el: HTMLElement, part: number, value: number) {
  const double = part === stLampParts.length;
  const color = colors[part];
  const id = `gift-lamp-${++uid}-`;
  let defs = "";
  function gradient(name: string, stops: string[]) {
    const key = id + name;
    defs += `<linearGradient id="${key}" x2="0" y2="1">${stops
      .map(
        (stop, i) =>
          `<stop offset="${i / (stops.length - 1)}" stop-color="${stop}"/>`,
      )
      .join("")}</linearGradient>`;
    return `url(#${key})`;
  }
  const gold = gradient("gold", [
    "#ffffed",
    "#fff276",
    "#ffb11c",
    "#fff784",
    "#ee7903",
  ]);
  const red = gradient("red", ["#ff547a", "#c30044", "#52052b"]);
  const rim = gradient("rim", ["white", color, "#302245", color, "white"]);
  const glass = gradient("glass", [color, "#28214e", "#100d27", color]);
  const face =
    circle(50, ink, ink, 5) +
    circle(45, double ? red : glass, double || value === 2 ? gold : rim, 10) +
    circle(37, "none", "#fff9", 2) +
    (double
      ? glyph(wMark, "translate(50 50) scale(.96)", gold, "#530e29")
      : "");
  el.classList.add("gift-lamp");
  el.dataset.part = String(part);
  el.dataset.level = String(value);
  el.style.setProperty("--light", color);
  el.setAttribute(
    "aria-label",
    double
      ? value
        ? "次回ダブル以上"
        : "ダブル消灯"
      : parts[part] + " Lv." + value,
  );
  el.innerHTML = svg(`<defs>${defs}</defs>${face}`, "gift-face");
  if (double) return;
  const image = new Image();
  image.src = symbolSource(stLampParts[part].symbol);
  image.alt = "";
  el.append(image);
  if (value === 2) {
    el.insertAdjacentHTML(
      "beforeend",
      svg(
        path(shield, red, ink, 7) +
          path(shield, "none", gold, 4) +
          glyph(vMark, "translate(76 84) scale(.82)", gold, "#64082b"),
        "gift-shield",
      ),
    );
  }
}
