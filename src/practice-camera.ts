import { playFinalCut } from "./audio.ts";
import { $ } from "./dom.ts";
import { asset } from "./files.ts";
import { practiceTake, type PracticeRows } from "./practice-takes.ts";
import "./styles/practice-camera.css";
import "./styles/practice-detail.css";
import "./styles/practice-reaction.css";

const deck = $("backdrop");
const panel = $("panel");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let current: HTMLElement | undefined;
let owner: object | undefined;
let rolling = false;
let smileTimer: number | undefined;

// Both reactions come from one rehearsal still. Request it once even on
// a practice run with no red lamps, before the course is known on screen.
let portrait: HTMLImageElement | undefined;
let requested = false;
function preparePortrait() {
  if (requested) return;
  requested = true;
  const photo = new Image();
  photo.alt = "";
  photo.decoding = "async";
  photo.fetchPriority = "low";
  photo.src = asset("assets/rehearsal.jpg");
  // A late decode may serve a later stop, never repaint a running cut.
  void photo.decode().then(
    () => {
      portrait = photo;
    },
    () => {
      // Keep the original close-up when this optional picture is missing.
    },
  );
}

function clear() {
  clearTimeout(smileTimer);
  current?.querySelector(".practice-reaction img")?.remove();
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
  if (shot.reaction && portrait) {
    const reaction = layer("reaction");
    reaction.dataset.cue = shot.reaction.cue;
    reaction.style.setProperty("--smile-eye", shot.reaction.eyeX + "%");
    reaction.append(portrait, layer("gleam"));
    node.append(reaction);
  }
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
  // At contact the hand takes the existing EXCELLENT sound. In both
  // shutters the face first peeks out at 12% of the 2.11s exposure.
  const faceCut = node.querySelector(".practice-reaction");
  if (!faceCut) return;
  const opening = faceCut.getAnimations()[0]?.effect;
  if (!opening) return;
  smileTimer = window.setTimeout(
    () => {
      if (
        current === node &&
        !node.hasAttribute("data-leaving") &&
        !document.hidden &&
        !panel.open &&
        !reduced.matches
      )
        playFinalCut("red");
    },
    Math.round(Number(opening.getTiming().duration) * 0.12),
  );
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
  if (step !== undefined) preparePortrait();
  if (step === undefined && !landed) return;
  if (current && step === 0) {
    // Match the eyes with the underlying room before lifting the cut.
    // Any stop, checkpoint or menu can interrupt this short exit.
    const node = current;
    if (node.hasAttribute("data-leaving")) return;
    clearTimeout(smileTimer);
    node.setAttribute("data-leaving", "");
    node.firstElementChild?.animate(
      { transform: "none" },
      { duration: 92, easing: "ease-out", fill: "forwards" },
    );
    // Both shutter directions can still be closed when the next lever is
    // pulled. Collapse each to a point so a closed slit cannot reopen.
    node
      .querySelector(".practice-reaction")
      ?.animate(
        { clipPath: "polygon(108% 42%,108% 42%,108% 42%,108% 42%)" },
        { duration: 80, easing: "ease-in", fill: "forwards" },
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
