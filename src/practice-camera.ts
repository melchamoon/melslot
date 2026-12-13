import { $ } from "./dom.ts";
import { asset } from "./files.ts";
import { practiceTake, type PracticeRows } from "./practice-takes.ts";
import "./styles/practice-camera.css";
import "./styles/practice-detail.css";

const deck = $("backdrop");
const panel = $("panel");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let current: HTMLElement | undefined;
let owner: object | undefined;
let rolling = false;

function clear() {
  current?.remove();
  current = undefined;
}
reduced.addEventListener("change", clear);
document.addEventListener("visibilitychange", clear);
panel.addEventListener("toggle", clear);

function layer(name: string) {
  const part = document.createElement("div");
  part.className = "practice-" + name;
  return part;
}

// The transition on the eighth lever snapshots real child nodes. Keep the
// cropped photos in that snapshot if the next input beats the camera home.
function crop(name: "instrument" | "hand") {
  const frame = layer(name);
  frame.append(layer("crop"));
  return frame;
}

function closeUp(rows: PracticeRows) {
  const shot = practiceTake(rows);
  if (!shot) return;
  const { player, color, pan, lens } = shot;
  const node = layer("take");
  node.dataset.player = player;
  node.dataset.color = color;
  node.dataset.pan = pan;
  node.setAttribute("aria-hidden", "true");
  const picture = player === "drum" ? "practice" : "frets";
  const source = new URL(asset("assets/" + picture + ".jpg"), document.baseURI);
  node.style.setProperty("--take-photo", 'url("' + source.href + '")');
  node.style.setProperty("--take-lens", String(lens));
  const face = layer("face");
  node.append(face);
  const glint = layer("glint");
  if (color === "blue") face.append(glint);
  else {
    const detail = layer("detail");
    if (color === "green" && player === "drum") detail.append(layer("pad"));
    detail.append(crop("instrument"), glint);
    if (color === "red") detail.append(crop("hand"));
    detail.append(layer("shade"));
    node.append(detail, layer("edge"));
  }
  node.onanimationend = (event) => {
    if (event.target === node && !event.pseudoElement && current === node)
      clear();
  };
  current = node;
  deck.append(node);
}

// Object identity distinguishes a real third stop from a storage restore.
// The active turn alone arms the camera. Repainting, changing settings or
// adding a bet to an already lit lamp must not start a second take.
export function showPracticeCamera(
  game: object,
  step: number | undefined,
  rows: PracticeRows | undefined,
  calm: boolean,
) {
  if (owner !== game) {
    clear();
    owner = game;
    rolling = false;
  }
  const landed = rolling && step === undefined;
  rolling = !!rows && step !== undefined;
  if (!rows || calm || reduced.matches || document.hidden || panel.open) {
    clear();
    return;
  }
  if (step === undefined && !landed) return;
  if (current && step === 0) {
    // Match the eyes with the underlying room before lifting the cut.
    // Any stop, checkpoint or menu can interrupt this short exit.
    const node = current;
    if (node.hasAttribute("data-leaving")) return;
    node.setAttribute("data-leaving", "");
    node.firstElementChild?.animate(
      { transform: "none" },
      { duration: 92, easing: "ease-out", fill: "forwards" },
    );
    for (const stripe of node.querySelectorAll(
      ".practice-detail,.practice-edge",
    ))
      stripe.animate({ opacity: 0 }, { duration: 95, fill: "forwards" });
    node.animate([{ opacity: 1, offset: 0.8 }, { opacity: 0 }], 115).onfinish =
      () => {
        if (current === node) clear();
      };
    return;
  }
  clear();
  if (landed) closeUp(rows);
}
