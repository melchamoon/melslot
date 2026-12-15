import type { HoldStory } from "./engine/types.ts";
import { asset } from "./files.ts";
import { $ } from "./dom.ts";

// The old composition remains fully painted until the next one is ready.
// Both cases keep one live camera node and the same lens across the edit.
const stills = new Map<HoldStory, HTMLImageElement>();
function prime(story: HoldStory) {
  const cached = stills.get(story);
  if (cached) return cached;
  const photo = new Image();
  photo.alt = "";
  photo.decoding = "async";
  photo.src = asset("assets/st-last-" + story + ".jpg");
  stills.set(story, photo);
  return photo;
}

let old: HTMLElement | undefined;
function clear() {
  old?.remove();
  old = undefined;
}
document.addEventListener("visibilitychange", clear);
matchMedia("(prefers-reduced-motion: reduce)").addEventListener(
  "change",
  clear,
);
$("panel").addEventListener("toggle", clear);

function dissolve(picture: HTMLImageElement) {
  const before = document.createElement("i");
  before.className = "st-dissolve";
  before.setAttribute("aria-hidden", "true");
  const style = getComputedStyle(picture);
  before.style.backgroundImage = 'url("' + picture.src + '")';
  before.style.transform = style.transform;
  before.style.transformOrigin = style.transformOrigin;
  before.style.filter = style.filter;
  before.style.scale = style.scale;
  old = before;
  picture.after(before);
  const fade = before.animate([{ opacity: 1 }, { opacity: 0 }], {
    id: "st-dissolve",
    duration: 320,
    easing: "ease-in-out",
    fill: "forwards",
  });
  fade.onfinish = () => {
    if (old === before) clear();
  };
}

let request = "";
let pending: HTMLImageElement | undefined;

// Drop any late load callback together with the outgoing angle. A fast
// player can already be on the verdict or the next story when it arrives.
export function releaseStill() {
  if (pending) pending.onload = null;
  pending = undefined;
  request = "";
  clear();
}
export function prepareStill(
  picture: HTMLImageElement,
  story: HoldStory,
  final = false,
  fresh = false,
) {
  const end = prime(story);
  const opening = asset("assets/st-" + story + ".jpg");
  const src = final ? end.getAttribute("src")! : opening;
  if (request === src) return;
  releaseStill();
  request = src;
  const show = () => {
    picture.classList.toggle("final-still", final);
    picture.src = src;
  };
  if (
    final &&
    picture.getAttribute("src") === opening &&
    picture.classList.contains("ready")
  ) {
    if (end.complete && end.naturalWidth) {
      if (fresh) dissolve(picture);
      show();
    } else if (!end.complete) {
      pending = end;
      end.onload = () => {
        if (request === src) show();
        pending = undefined;
        end.onload = null;
      };
    }
    return;
  }
  picture.classList.remove("ready");
  show();
}
