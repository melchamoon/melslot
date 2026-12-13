import type { GameState } from "./engine/types.ts";
import { gameZone } from "./engine/zone.ts";
import { inPractice, practiceDisplay } from "./engine/practice.ts";
import { screenPlace } from "./story.ts";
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
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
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

function nextCut(s: GameState, held: boolean): Cut | undefined {
  const old = cabinet.dataset;
  const zone = gameZone(s);
  // A result card can hide a stage that is already updating underneath.
  // Fade its last frame out even when both location keys are identical.
  const same = held ? "return" : undefined;
  if (zone === "normal") {
    const next = screenPlace(s);
    if (next === "green-room" || next === "night-park")
      return old.location === next ? same : next;
    if (old.zone !== zone) return "return";
    if (old.location !== next) return "place";
    if (s.spin?.boostView) return same;
  }
  const cue = practiceDisplay(s);
  if (cue && inPractice(cue)) {
    const course = cue.course!;
    if (old.practice === String(course.target))
      return screen.querySelector("#failure[data-continued]") ? "next" : same;
    if (course.target === 8 && !course.marks.length) return "practice";
    return "next";
  }
  if (old.zone !== zone || (zone === "at" && old.track !== s.track))
    return "return";
  return same;
}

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
reduce.addEventListener("change", clearSceneChange);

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
export function captureSceneChange(s: GameState, film: boolean, held = false) {
  if (s.moviesMode !== "all" || reduce.matches || document.hidden)
    return undefined;
  const kind = film ? "film" : nextCut(s, held);
  if (!kind) return undefined;
  const photo = sceneStill(screen);
  return () => display(kind, photo);
}

// Skip and error paths leave no film behind. Only dissolve the last
// decoded frame on natural completion, never a debug or gallery preview.
export function leaveSceneFilm(video: HTMLVideoElement) {
  if (!bridge || video !== player) return;
  clearSceneChange();
  if (!video.ended || reduce.matches || document.hidden) return;
  const frame = lastFrame(video);
  if (frame) display("end", frame);
}
