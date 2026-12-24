import { asset } from "./files.ts";
import { chargeCuts, type StoryFrame } from "./st-story.ts";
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
  for (const i of chargeCuts) prime("charge-" + i);
  for (let i = 1; i <= moves.length; i++) {
    prime("move-" + i);
    prime("close-" + i);
  }
}

// Face centre in percent of the original artwork, then the close-up scale.
type Portrait = readonly [x: number, y: number, scale: number];
const portraits: readonly (readonly [Portrait, Portrait?])[] = [
  [[56.5, 29, 3.6]],
  [[59, 22, 3.4]],
  [
    [32.5, 29, 4],
    [67, 32, 3.1],
  ],
  [[50, 38, 5]],
  [[54, 29, 3.3]],
  [
    [35, 38, 5],
    [65, 27, 4],
  ],
  [[59, 40, 5]],
  [[56, 31, 4.4]],
  [
    [29, 48, 5.6],
    [75, 41, 4.6],
  ],
];
function closeUp([x, y, scale]: Portrait, target: number) {
  const left = target - 50 + (50 - x) * scale;
  const top = -13 + (50 - y) * scale;
  return `translate(${left}%, ${top}%) scale(${scale})`;
}
let detail: HTMLImageElement | undefined;
let partner: HTMLElement | undefined;

// The new artwork is composed at the final framing. Blend it over both
// lenses only in the last part of the push, when their faces line up.
function revealDetail(
  picture: HTMLImageElement,
  move: number,
  animate: boolean,
) {
  const image = prime("close-" + move);
  detail = image;
  image.className = "st-detail";
  if (!image.complete) {
    image.onload = () => {
      image.onload = null;
      if (detail === image && animate && !suppressTransition)
        image.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 80 });
    };
  }
  picture.parentElement!.append(image);
  if (!animate || !image.complete || !image.naturalWidth) return;
  image.animate(
    [
      { opacity: 0, transform: "scale(.91)" },
      { opacity: 1, transform: "scale(1)" },
    ],
    {
      id: "st-detail",
      delay: 180,
      duration: 80,
      easing: "ease-out",
      fill: "backwards",
    },
  );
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
  for (const animation of detail?.getAnimations() ?? []) animation.cancel();
}
document.addEventListener("visibilitychange", settleStill);
$("panel").addEventListener("toggle", () => {
  if ($("panel").open) settleStill();
});
export function releaseStill() {
  if (pending) pending.onload = null;
  pending = undefined;
  if (detail) detail.onload = null;
  detail?.remove();
  detail = undefined;
  partner?.remove();
  partner = undefined;
  request = "";
  clear();
}

// Freeze the outgoing lens before replacing the plate. Only the old
// opaque image fades, over an already loaded, fully opaque new one.
export function prepareStill(
  picture: HTMLImageElement,
  frame: StoryFrame,
  fresh: boolean,
  flashCut: boolean,
  onShown: () => void,
) {
  const name = frame.cut ? "charge-" + frame.cut : "move-" + frame.move;
  const faces =
    frame.move && frame.stops === 3 ? portraits[frame.move - 1] : undefined;
  const zoom = frame.cut || faces ? 1 : 1.02;
  const key = name + "/" + zoom;
  if (request === key) {
    if (!pending || pending.complete) onShown();
    return;
  }
  releaseStill();
  request = key;
  suppressTransition = false;
  const photo = prime(name);
  if (frame.move && frame.move !== 9) prime("fail-" + frame.move);
  if (frame.move)
    void prime("close-" + frame.move)
      .decode()
      .catch(() => {});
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
    // Reading the lens lays out the whole page, so only read it to use it.
    const lens = changed ? "" : getComputedStyle(picture).transform;
    if (
      animate &&
      !flashCut &&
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
        before.style.transform = getComputedStyle(picture).transform;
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
      // Decode the preloaded move in the same paint as the first pulse.
      picture.decoding = flashCut ? "sync" : "auto";
      picture.src = photo.src;
    }
    picture.classList.add("ready");
    onShown();
    if (faces?.[1]) {
      partner = document.createElement("div");
      partner.className = "st-partner";
      const right = picture.cloneNode();
      if (!(right instanceof HTMLImageElement)) return;
      right.style.transition = "none";
      right.style.transform = closeUp(faces[1], 75);
      partner.append(right);
      picture.after(partner);
      if (animate && !changed)
        right.animate(
          [{ transform: lens }, { transform: right.style.transform }],
          { duration: 260, easing: "ease-out" },
        );
    }
    picture.style.transition =
      !changed && animate ? "transform 260ms ease-out" : "none";
    picture.style.transform = faces
      ? closeUp(faces[0], faces[1] ? 25 : 50)
      : "scale(" + zoom + ")";
    if (faces && frame.move)
      revealDetail(picture, frame.move, animate && !changed);
    if (animate && changed && zoom > 1)
      picture.animate(
        [{ transform: "scale(1)" }, { transform: picture.style.transform }],
        { duration: 420, easing: "ease-out", id: "st-push" },
      );
  }
  if (photo.src === picture.src)
    for (const anim of picture.getAnimations())
      if (anim.id === "st-push") anim.finish();
  if (flashCut || (photo.complete && photo.naturalWidth)) paint();
  else {
    pending = photo;
    photo.onload = paint;
  }
}
