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
let suppressTransition = false;
function clear() {
  old?.remove();
  old = undefined;
}
export function settleStill() {
  suppressTransition = true;
  clear();
}
document.addEventListener("visibilitychange", settleStill);
$("panel").addEventListener("toggle", () => {
  if ($("panel").open) settleStill();
});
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
    : [1.02, 1.04, 1.065, 1.15][frame.stops ?? 0];
  const key = name + "/" + zoom;
  if (request === key) return;
  releaseStill();
  request = key;
  suppressTransition = false;
  const photo = prime(name);
  const requestedAt = performance.now();
  const failure =
    frame.pursuit && frame.stops === 0
      ? document.querySelector<HTMLElement>("#failure:not([hidden])")
      : null;
  const prior = failure
    ? getComputedStyle(failure)
    : !frame.cut && !frame.stops && !picture.classList.contains("ready")
      ? getComputedStyle(picture.closest(".lcd")!)
      : undefined;
  const priorBackground =
    prior?.backgroundImage === "none" ? undefined : prior?.backgroundImage;
  const priorSize = prior?.backgroundSize;
  const priorShade = failure
    ? getComputedStyle(failure, "::before").backgroundImage
    : undefined;
  function paint() {
    if (request !== key) return;
    const animate =
      fresh &&
      !suppressTransition &&
      performance.now() - requestedAt < 180 &&
      !document.hidden &&
      !$("panel").open &&
      !picture.closest("[data-calm]") &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches;
    const changed = picture.src !== photo.src;
    const lens = getComputedStyle(picture).transform;
    if (
      animate &&
      changed &&
      (priorBackground || picture.classList.contains("ready"))
    ) {
      const before = document.createElement("i");
      before.className = "st-dissolve";
      if (priorBackground) {
        before.style.backgroundImage =
          priorShade && priorShade !== "none"
            ? priorShade + ", " + priorBackground
            : priorBackground;
        before.style.backgroundSize =
          priorShade && priorShade !== "none"
            ? "100% 100%, 100% 100%, " + priorSize
            : (priorSize ?? "cover");
      } else {
        before.style.backgroundImage = 'url("' + picture.src + '")';
        before.style.transform = lens;
      }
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
