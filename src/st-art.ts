import { asset } from "./files.ts";
import type { StoryFrame } from "./st-story.ts";
import { moves } from "./engine/hold-story.ts";
import { $ } from "./dom.ts";

const cache = new Map<string, HTMLImageElement>();
function prime(name: string) {
  const cached = cache.get(name);
  if (cached) return cached;
  const photo = new Image();
  photo.alt = "";
  photo.decoding = "async";
  photo.fetchPriority = "low";
  photo.src = asset("assets/st-" + name + ".jpg");
  cache.set(name, photo);
  return photo;
}
export function primeStory() {
  if (cache.has("charge-1")) return;
  for (let i = 1; i <= 12; i++) prime("charge-" + i);
  for (let i = 1; i <= moves.length; i++) prime("move-" + i);
}

let request = "";
let old: HTMLElement | undefined;
let pending: HTMLImageElement | undefined;
function clear() {
  old?.remove();
  old = undefined;
}
document.addEventListener("visibilitychange", clear);
$("panel").addEventListener("toggle", clear);
export function releaseStill() {
  if (pending) pending.onload = null;
  pending = undefined;
  request = "";
  clear();
}

// Freeze the outgoing lens before replacing the plate. Only the old
// opaque image fades, over an already loaded, fully opaque new one.
export function prepareStill(
  picture: HTMLImageElement,
  frame: StoryFrame,
  fresh: boolean,
) {
  const name = frame.cut ? "charge-" + frame.cut : "move-" + frame.move;
  const zoom = frame.cut
    ? [1.035, 1.055, 1.065, 1.025][(frame.cut - 1) % 4]
    : [1.02, 1.04, 1.065, 1.08][frame.stops ?? 0];
  const key = name + "/" + zoom;
  if (request === key) return;
  releaseStill();
  request = key;
  const photo = prime(name);
  function paint() {
    if (request !== key) return;
    const animate = fresh && !document.hidden && !$("panel").open;
    const changed = picture.src !== photo.src;
    const lens = getComputedStyle(picture).transform;
    if (animate && changed && picture.classList.contains("ready")) {
      const before = document.createElement("i");
      before.className = "st-dissolve";
      before.style.backgroundImage = 'url("' + picture.src + '")';
      before.style.transform = lens;
      picture.after(before);
      old = before;
      before.animate([{ opacity: 1 }, { opacity: 0 }], {
        id: "st-dissolve",
        duration: 180,
        fill: "forwards",
      }).onfinish = () => {
        if (old === before) clear();
      };
    }

    if (changed) {
      for (const anim of picture.getAnimations()) anim.cancel();
      picture.src = photo.src;
    }
    picture.classList.add("ready");
    picture.style.transform = "scale(" + zoom + ")";
    if (animate && changed && zoom > 1)
      picture.animate(
        [{ transform: "scale(1)" }, { transform: picture.style.transform }],
        { duration: 420, easing: "ease-out", id: "st-push" },
      );
  }
  if (photo.src === picture.src)
    for (const anim of picture.getAnimations())
      if (anim.id === "st-push") anim.finish();
  picture.style.transition =
    photo.src === picture.src && fresh ? "transform 260ms ease-out" : "none";
  if (photo.complete && photo.naturalWidth) paint();
  else {
    pending = photo;
    photo.onload = paint;
  }
}
