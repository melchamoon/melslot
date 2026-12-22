import { type CueShot, isMoment, shotFile } from "./cue-shot.ts";
import { asset } from "./files.ts";
import "./styles/cue-shots.css";

export const isOutingShot = (art?: string) =>
  !!art && /^outing-(selfie-[123]|hats|mannequin|shades)$/.test(art);

interface ShotView {
  frame: HTMLElement;
  art: string;
  ready: boolean;
}

let current: ShotView | undefined;
// The previous picture of the same talk waits below until the next is ready.
let under: HTMLElement | undefined;
let leaving: HTMLElement | undefined;
export function dropLeavingShot() {
  leaving?.remove();
  leaving = undefined;
}
function dropUnder() {
  under?.remove();
  under = undefined;
}
// Give up the id at once, so the next exchange never finds the old picture,
// and hold the frame exactly where its slow push had reached.
function rest(frame: HTMLElement, name: string) {
  const photo = frame.firstElementChild;
  if (photo instanceof HTMLImageElement) {
    const { transform, transformOrigin } = getComputedStyle(photo);
    photo.style.transform = transform;
    photo.style.transformOrigin = transformOrigin;
  }
  frame.onanimationend = null;
  frame.removeAttribute("id");
  frame.className = name;
}
// Dissolve a finished close-up into the live background.
function leave(frame: HTMLElement) {
  dropLeavingShot();
  if (
    frame.hasAttribute("data-outing-shot") &&
    !frame.hasAttribute("data-follow")
  )
    frame.style.setProperty(
      "--outing-edge",
      getComputedStyle(frame).getPropertyValue("--outing-edge"),
    );
  rest(frame, "cue-shot-leaving");
  frame.onanimationend = (event) => {
    if (leaving === frame && event.target === frame) dropLeavingShot();
  };
  leaving = frame;
}
function clear(fresh = false) {
  const shown = current?.frame.isConnected ? current.frame : under;
  if (shown !== under) dropUnder();
  if (fresh && shown) {
    leave(shown);
    under = undefined;
  } else {
    shown?.remove();
    dropUnder();
  }
  current = undefined;
}

// Fetch the pictures of the talk on screen at its first line, and let go of
// the ones that can no longer appear.
const warmed = new Map<string, HTMLImageElement>();
export function warmShots(names: readonly string[]) {
  for (const name of warmed.keys())
    if (!names.includes(name)) warmed.delete(name);
  for (const name of names) {
    if (warmed.has(name)) continue;
    const image = new Image();
    image.decoding = "async";
    image.fetchPriority = "low";
    image.src = asset(shotFile(name));
    warmed.set(name, image);
  }
}

function present(screen: HTMLElement, view: ShotView) {
  const { frame } = view;
  if (current !== view || frame.isConnected || !view.ready || document.hidden)
    return;
  if (!under) {
    // Paint above the moving background but behind every existing caption.
    screen.prepend(frame);
    return;
  }
  under.after(frame);
  if (!frame.hasAttribute("data-arrive")) dropUnder();
  else
    frame.onanimationend = (event) => {
      if (current === view && event.target === frame && !event.pseudoElement)
        dropUnder();
    };
}

function prepare(screen: HTMLElement, art: string, fresh: boolean): ShotView {
  const frame = document.createElement("div");
  frame.id = "cueShot";
  frame.dataset.kind = isMoment(art) ? art : "talk";
  frame.dataset.art = art;
  frame.toggleAttribute("data-outing-shot", isOutingShot(art));
  frame.setAttribute("aria-hidden", "true");
  // Keep the entry decision made by the first stop, even when a reply
  // arrives while the picture is still decoding.
  frame.toggleAttribute("data-arrive", fresh);
  // The next picture of a talk starts as close as the last one ended.
  frame.toggleAttribute("data-follow", !!under);
  const photo = new Image();
  photo.alt = "";
  photo.draggable = false;
  photo.decoding = "async";
  frame.append(photo);
  const view = { frame, art, ready: false };
  photo.src = asset(shotFile(art));
  // A quick reply may supersede this request, even with the same filename.
  // Leave the original backdrop intact for missing or undecodable art.
  void photo.decode().then(
    () => {
      view.ready = true;
      present(screen, view);
    },
    () => {
      if (current === view && frame.hasAttribute("data-outing-shot"))
        dropUnder();
    },
  );
  return view;
}

export function showCueShot(
  screen: HTMLElement,
  shot: CueShot | undefined,
  fresh: boolean,
) {
  if (!shot || (document.hidden && !isOutingShot(shot.art))) {
    clear(fresh);
    return;
  }
  dropLeavingShot();
  const { art, beat } = shot;
  if (current && current.art !== art) {
    if (fresh && current.frame.isConnected) {
      dropUnder();
      under = current.frame;
      rest(under, "cue-shot-under");
      current = undefined;
    } else if (!under || !fresh) clear();
  }
  if (current?.art !== art) current = prepare(screen, art, fresh);
  current.frame.dataset.beat = beat;
  present(screen, current);
}
