import type { GameState } from "./engine/types.ts";
import { nextSceneCut, type SceneStage } from "./scene-stage.ts";
import { element } from "./dom.ts";
import { sceneStill, lastFrame } from "./scene-still.ts";
import { dressCut } from "./stage-wipe.ts";
import "./styles/scene-change.css";
import "./styles/green-room.css";
import "./styles/night-park.css";
import "./styles/stage-wipe.css";
import "./styles/studio-wipe.css";

const screen = element(".lcd");
const cabinet = element("main");
const player = element(HTMLVideoElement, ".lcd > video");
const duration = {
  place: 1140,
  "green-room": 1420,
  "night-park": 1320,
  practice: 1630,
  next: 455,
  return: 380,
  film: 235,
  end: 210,
};
type Cut = keyof typeof duration;

let current:
  { node: HTMLDivElement; kind: Cut; image?: HTMLImageElement } | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
let bridge = false;
function detach() {
  clearTimeout(timer);
  player.removeEventListener("playing", startCut);
  if (current?.image) current.image.onload = current.image.onerror = null;
}
function removeCut() {
  detach();
  current?.node.remove();
  current = undefined;
}
function startCut() {
  if (!current) return;
  detach();
  delete current.node.dataset.waiting;
  timer = setTimeout(removeCut, duration[current.kind]);
}
export function clearSceneChange() {
  bridge = false;
  removeCut();
}

// Use the resolved CSS URL, including the standalone build's blob: URLs.
// Loading cannot block a lever press or hold the visual beyond the watchdog.
function incomingStill() {
  const css = getComputedStyle(screen).backgroundImage;
  const url = /^url\("(.+)"\)$/.exec(css)?.[1];
  if (!url) return undefined;
  const image = new Image();
  image.src = url;
  return image.complete ? undefined : image;
}
function display(kind: Cut, photo: HTMLElement) {
  clearSceneChange();
  const cut = document.createElement("div");
  cut.className = "scene-cut";
  cut.setAttribute("aria-hidden", "true");
  cut.dataset.cut = kind;
  cut.style.setProperty("--cut-time", duration[kind] + "ms");
  cut.append(photo);
  if (kind === "practice") {
    const card = document.createElement("div");
    card.className = "practice-card";
    card.append(document.createElement("i"));
    cut.append(card);
  }
  dressCut(cut, cabinet.dataset.location);
  bridge = kind === "film";
  const image = bridge ? undefined : incomingStill();
  current = { node: cut, kind, image };
  if (image || (bridge && player.readyState < 2)) {
    cut.dataset.waiting = "";
    if (image) image.onload = image.onerror = startCut;
    else player.addEventListener("playing", startCut);
    timer = setTimeout(startCut, 1500);
  } else startCut();
  screen.append(cut);
}

// Capture the outgoing live DOM on the accepted lever (or an immediate
// award). Paint the new DOM before mounting the outgoing frame above it.
export function captureSceneChange(
  s: GameState,
  old: SceneStage | undefined,
  film: boolean,
  held: boolean,
) {
  if (document.hidden) return undefined;
  const kind = film
    ? "film"
    : old &&
      nextSceneCut(
        s,
        old,
        held,
        !!screen.querySelector("#failure[data-continued]"),
      );
  if (!kind) return undefined;
  const photo = sceneStill(screen);
  return () => display(kind, photo);
}

// Skip and error paths leave no film behind. Only dissolve the last
// decoded frame on natural completion, never a debug preview.
export function leaveSceneFilm(video: HTMLVideoElement) {
  if (!bridge || video !== player) return;
  clearSceneChange();
  if (!video.ended || document.hidden) return;
  const frame = lastFrame(video);
  if (frame) display("end", frame);
}
