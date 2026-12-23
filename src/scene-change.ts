import type { GameState } from "./engine/types.ts";
import { nextSceneCut, type SceneStage } from "./scene-stage.ts";
import { element } from "./dom.ts";
import { sceneStill, lastFrame } from "./scene-still.ts";
import { dressCut } from "./stage-wipe.ts";
import { dropLeavingShot } from "./cue-shots.ts";
import { playSample } from "./audio.ts";
import { holdTicket, presentTicket, releaseTicket } from "./stamp-ticket.ts";
import {
  cardSlot,
  drawTitle,
  titleCard,
  type PassingCard,
} from "./title-card.ts";
import { memoTitle } from "./memo-title.ts";
import { practiceTitle } from "./practice-title.ts";
import { retryTitle } from "./retry-title.ts";
import "./styles/scene-change.css";
import "./styles/training-room.css";
import "./styles/night-park.css";
import "./styles/stage-wipe.css";

const screen = element(".lcd");
const player = element(HTMLVideoElement, ".lcd > video");
const duration = {
  place: 610,
  "training-room": 1240,
  "night-park": 1110,
  practice: 420,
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
// The words change on the old picture, and the guitarist's close-up answers.
// The frets take over behind it while the title hops on to the meter.
const retryWipe = 750;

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
// The title of the destination lives beside the wipe, not inside it: the old
// frame can leave while the letters keep playing.
const announcement = cardSlot();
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
  const { node, kind, born } = current;
  delete node.dataset.waiting;
  let wait = 0;
  if (kind === "place") {
    current.born = performance.now();
    playSample("pageTurn");
  } else if (kind === "practice") announcement.show(practiceTitle());
  else if (kind === "training-room") announcement.show(memoTitle());
  else if (kind === "night-park") {
    playSample("nightPark");
    announcement.show(parkTitle());
  } else if (kind === "retry") {
    wait = Math.max(0, retryWipe - (performance.now() - born));
    node.style.setProperty("--wipe-wait", wait + "ms");
  }
  timer = setTimeout(finishCut, wait + duration[kind]);
}
function parkTitle(): PassingCard {
  const card = titleCard("park", ["夜の公園"]);
  card.setAttribute("aria-hidden", "true"); // Already announced by the HUD.
  return { card, ms: drawTitle(card, "park").ms };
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
  announcement.clear();
  releaseTicket();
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
  dressCut(cut);
  bridge = kind === "film";
  const image = bridge ? undefined : incomingStill();
  current = { node: cut, kind, image, follow, born: performance.now() };
  // The title of the destination comes on top.
  screen.append(cut);
  if (image || (bridge && player.readyState < 2)) {
    cut.dataset.waiting = "";
    if (image) image.onload = image.onerror = startCut;
    else player.addEventListener("playing", startCut);
    timer = setTimeout(startCut, 1500);
  } else startCut();
  if (kind === "retry") announcement.show(retryTitle(photo));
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
