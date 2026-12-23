import type { GameState } from "./engine/types.ts";
import { nextSceneCut, type SceneStage } from "./scene-stage.ts";
import { element } from "./dom.ts";
import { sceneStill, lastFrame } from "./scene-still.ts";
import { dressCut } from "./stage-wipe.ts";
import { dropLeavingShot } from "./cue-shots.ts";
import { portraitCut } from "./portrait-cut.ts";
import { playSample } from "./audio.ts";
import { holdTicket, presentTicket, releaseTicket } from "./stamp-ticket.ts";
import "./styles/scene-change.css";
import "./styles/training-room.css";
import "./styles/night-park.css";
import "./styles/stage-wipe.css";
import "./styles/studio-wipe.css";
import "./styles/retry-cut.css";

const screen = element(".lcd");
const player = element(HTMLVideoElement, ".lcd > video");
const duration = {
  place: 610,
  "training-room": 1420,
  "night-park": 1320,
  practice: 1630,
  next: 455,
  retry: 455,
  return: 380,
  film: 235,
  end: 210,
};
screen.style.setProperty("--page-time", duration.place + "ms");
type Cut = keyof typeof duration;
// What the previous lever's song failure announces after it is dissolved.
export type Follow = "retry" | "stamp";
// The guitar close-up runs first. Backstage gives way to the frets behind it.
const retryWipe = 340;

let current:
  | {
      node: HTMLDivElement;
      kind: Cut;
      image?: HTMLImageElement;
      follow?: Follow;
      born: number;
    }
  | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
let bridge = false;
let announcement: HTMLElement | undefined;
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
// Only the natural end of the old frame reveals the normal screen.
function finishCut() {
  const follow = current?.follow;
  removeCut();
  if (follow === "stamp") presentTicket();
}
function startCut() {
  if (!current) return;
  detach();
  delete current.node.dataset.waiting;
  if (current.kind === "place") {
    current.born = performance.now();
    playSample("pageTurn");
  } else if (current.kind === "night-park") playSample("nightPark");
  else if (current.kind === "practice") playSample("practiceStart");
  let wait = 0;
  if (current.kind === "retry") {
    wait = Math.max(0, retryWipe - (performance.now() - current.born));
    current.node.style.setProperty("--retry-wait", wait + "ms");
  }
  timer = setTimeout(finishCut, wait + duration[current.kind]);
}
function clearAnnouncement() {
  announcement?.remove();
  announcement = undefined;
}
// On the first stop keep only the turning background behind the live HUD.
export function stopSceneChange() {
  if (current?.kind !== "place" || current.node.hasAttribute("data-waiting"))
    return clearSceneChange();
  const cut = current.node;
  if (cut.hasAttribute("data-finishing")) return;
  cut.dataset.finishing = "";
  for (const layer of cut.querySelectorAll(".scene-frame > :not(:first-child)"))
    layer.remove();
  const remaining = duration.place - (performance.now() - current.born);
  if (remaining <= 150) return;
  for (const animation of cut.getAnimations({ subtree: true }))
    animation.playbackRate = remaining / 150;
  clearTimeout(timer);
  timer = setTimeout(finishCut, 150);
}

// The settled screen underneath already shows the destination and count.
export function clearSceneChange() {
  bridge = false;
  removeCut();
  clearAnnouncement();
  releaseTicket();
}

// The guitarist's close-up and the title live beside the wipe, not inside
// it, so the 455ms frame can leave while the 1120ms cut keeps playing.
function announceRetry() {
  const layer = document.createElement("div");
  layer.className = "retry-cut";
  layer.setAttribute("role", "status");
  const shade = document.createElement("i");
  shade.className = "retry-shade";
  shade.setAttribute("aria-hidden", "true");
  const title = document.createElement("b");
  const go = document.createElement("em");
  go.textContent = "一回！";
  // Name the destination as well. A direct pass at 8G never comes here.
  const next = document.createElement("small");
  next.textContent = "ギター練習";
  title.append(next, "もう", go);
  // Reduced motion keeps the close-up in the same order, only fading it.
  const cut = portraitCut(layer, "normal", "string");
  cut.onanimationend = (event) => {
    if (event.target === cut) cut.remove();
  };
  layer.append(shade, cut, title);
  // The rewind turns into a rise that peaks as the title lands.
  playSample("practiceRetry", 0.55);
  title.onanimationend = (event) => {
    if (event.animationName === "retry-title" && announcement === layer)
      clearAnnouncement();
  };
  announcement = layer;
  screen.append(layer);
}

// Use the resolved CSS URL, including the standalone build's blob: URLs.
// Loading cannot block a lever press or hold the visual beyond the watchdog.
function incomingStill() {
  const css = getComputedStyle(screen).backgroundImage;
  // The first layer is the picture on top.
  const url = /^url\("(.+?)"\)/.exec(css)?.[1];
  if (!url) return undefined;
  const image = new Image();
  image.src = url;
  return image.complete ? undefined : image;
}
function display(kind: Cut, photo: HTMLElement, follow?: Follow) {
  clearSceneChange();
  // The outgoing frame already carries the close-up.
  dropLeavingShot();
  // Keep the settled card out of sight until the normal screen is back.
  if (follow === "stamp") holdTicket();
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
  dressCut(cut);
  bridge = kind === "film";
  const image = bridge ? undefined : incomingStill();
  current = { node: cut, kind, image, follow, born: performance.now() };
  if (image || (bridge && player.readyState < 2)) {
    cut.dataset.waiting = "";
    if (image) image.onload = image.onerror = startCut;
    else player.addEventListener("playing", startCut);
    timer = setTimeout(startCut, 1500);
  } else startCut();
  screen.append(cut);
  if (kind === "retry") announceRetry();
}

// Capture the outgoing live DOM on the accepted lever (or an immediate
// award). Paint the new DOM before mounting the outgoing frame above it.
export function captureSceneChange(
  s: GameState,
  old: SceneStage | undefined,
  film: boolean,
  held: boolean,
  follow?: Follow,
) {
  if (document.hidden) return undefined;
  const kind = film
    ? "film"
    : old && nextSceneCut(s, old, held, follow === "retry");
  if (!kind) return undefined;
  const photo = sceneStill(screen);
  // Only a cut back to the normal screen can carry the stamp card.
  const next =
    kind === "retry" || (follow === "stamp" && kind !== "film")
      ? follow
      : undefined;
  return () => display(kind, photo, next);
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
