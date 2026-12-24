import { type CueShot, isMoment, shotFile } from "./cue-shot.ts";
import { asset } from "./files.ts";
import "./styles/cue-shots.css";

// The point each push closes in on, in % of the picture, and its scale. The
// slow lean that follows closes in on the same point, unless a fourth number
// gives the height it holds still, to keep the heads above low hands or shoes.
const dailyFocus: Record<string, [number, number, number?, number?]> = {
  "night-curtain": [36, 91, 1.06],
  "night-hush": [38, 38],
  "night-run": [45, 37],
  "night-broom": [42, 42],
  "night-sleep": [45, 47],
  "arcade-wave": [50, 45],
  "arcade-hot": [44, 93, 1.05],
  "arcade-cheer": [46, 38],
  "arcade-glass": [56, 35],
  "duo-quilt": [34, 92, 1.08, 20],
  "duo-audience": [48, 50],
  "duo-picks": [95, 94, 1.05, 20],
  "duo-order": [62, 38],
  "duo-mirror": [34, 30],
  "walk-line-1": [38, 95, 1.055, 20],
  "walk-line-2": [50, 32, 1.04],
  "walk-line-3": [51, 88, 1.08, 10],
  "walk-shadow": [52, 49],
  "walk-map": [50, 42],
  "walk-turn": [45, 37],
  "diner-flag": [19, 49, 1.045],
  "diner-glass": [55, 66],
  "diner-karaage": [46, 66, 1.07, 10],
  "diner-ketchup": [42, 95, 1.06, 20],
  "potato-point": [45, 47],
  "potato-reach": [70, 86, 1.05],
  "potato-caught": [54, 70, 1.045, 20],
  "potato-stolen": [61, 42, 1.065],
  "instruments-pose": [55, 44],
  "instruments-price": [23, 69, 1.08, 10],
  "instruments-coins": [50, 63, 1.1],
  "instruments-stool": [42, 56],
  "instruments-tambourine": [48, 45],
  "records-pose": [44, 44],
  "records-listen": [57, 32],
  "records-swap": [50, 34],
  "store-same": [49, 88, 1.08, 10],
  "store-freeze": [48, 35],
  "store-gum": [46, 44],
  "store-softserve": [55, 5, 1.055],
  "river-pigeons": [50, 68],
  "river-cat": [52, 55],
  "river-bug": [52, 59, 1.06],
  "river-dandelion": [55, 38],
  "river-sky": [48, 35],
  "river-stand": [54, 43],
};
export const isDailyShot = (art?: string) =>
  !!art &&
  (Object.hasOwn(dailyFocus, art) ||
    /^outing-(selfie-[123]|hats|mannequin|shades)$/.test(art));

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
    const { transform, transformOrigin, scale, translate } =
      getComputedStyle(photo);
    photo.style.transform = transform;
    photo.style.scale = scale;
    photo.style.translate = translate;
    photo.style.transformOrigin = transformOrigin;
  }
  frame.onanimationend = null;
  frame.removeAttribute("id");
  frame.className = name;
}
// How close a held picture had come, both moves together.
function closeness(frame: HTMLElement) {
  const photo = frame.firstElementChild;
  if (!(photo instanceof HTMLElement)) return 1;
  const { transform, scale } = photo.style;
  return new DOMMatrix(transform).a * (Number(scale) || 1);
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
  const push = Number(getComputedStyle(frame).getPropertyValue("--push"));
  frame.style.setProperty(
    "--near",
    String(Math.max(1, closeness(under) / push)),
  );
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
  frame.toggleAttribute("data-outing-shot", isDailyShot(art));
  const focus = dailyFocus[art];
  if (focus) {
    const [x, y, push = 1.08, still = y] = focus;
    frame.style.setProperty("--focus", x + "% " + y + "%");
    frame.style.setProperty("--push", String(push));
    frame.style.setProperty("--drop", y - still + "%");
  }
  frame.setAttribute("aria-hidden", "true");
  // Keep the entry decision made by the first stop, even when a reply
  // arrives while the picture is still decoding.
  frame.toggleAttribute("data-arrive", fresh);
  // The next picture of a talk starts as close as the last one ended.
  frame.toggleAttribute("data-follow", !!under);
  const photo = new Image();
  photo.className = "cue-photo";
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
      // A failed follow-up leaves the last decoded frame in place.
    },
  );
  return view;
}

export function showCueShot(
  screen: HTMLElement,
  shot: CueShot | undefined,
  fresh: boolean,
) {
  // The bubble settles with the line, before its picture has been decoded.
  if (shot) screen.dataset.lineArt = shot.art;
  else delete screen.dataset.lineArt;
  if (!shot || (document.hidden && !isDailyShot(shot.art))) {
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
