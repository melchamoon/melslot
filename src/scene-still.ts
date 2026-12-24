import { titlePicture } from "./titles/player.ts";

// Freeze only the visible parts of the outgoing LCD, before update() paints
// new counters and cues. No live controls, duplicate ids or cloned players.
// Firefox has no shorthand for a background clipped to its text, so that one
// is copied by its parts.
const paint = [
  "position",
  "inset",
  "z-index",
  "box-sizing",
  "width",
  "height",
  "display",
  "grid-template-columns",
  "grid-area",
  "place-items",
  "place-content",
  "gap",
  "flex",
  "flex-direction",
  "padding",
  "margin",
  "border",
  "border-bottom",
  "border-left",
  "border-top",
  "border-right",
  "border-radius",
  "background-color",
  "background-image",
  "background-position",
  "background-size",
  "background-repeat",
  "background-origin",
  "background-clip",
  "box-shadow",
  "opacity",
  "mix-blend-mode",
  "overflow",
  "font-family",
  "font-size",
  "font-style",
  "font-variant-numeric",
  "font-weight",
  "color",
  "letter-spacing",
  "line-height",
  "white-space",
  "text-align",
  "text-shadow",
  "-webkit-text-stroke",
  "paint-order",
  "transform",
  "transform-origin",
  "translate",
  "scale",
  "rotate",
  "mask-image",
  "clip-path",
  "filter",
  "object-fit",
  "object-position",
];

function copyPaint(target: HTMLElement, style: CSSStyleDeclaration) {
  for (const key of paint)
    target.style.setProperty(key, style.getPropertyValue(key));
}
export function lastFrame(video: HTMLVideoElement) {
  if (video.readyState < 2) return undefined;
  const frame = document.createElement("canvas");
  frame.width = 960;
  frame.height = 540;
  const brush = frame.getContext("2d");
  if (!brush) return undefined;
  try {
    brush.drawImage(video, 0, 0, frame.width, frame.height);
  } catch {
    // The platform may have already released the final decoded frame.
    return undefined;
  }
  frame.className = "scene-frame";
  return frame;
}

function freezeLight(source: Element, photo: HTMLElement, pseudo: string) {
  const view = getComputedStyle(source, pseudo);
  if (view.content === "none" || view.display === "none") return;
  const light = document.createElement("div");
  light.className = "scene-light";
  copyPaint(light, view);
  photo.append(light);
}

// Gold or white lettering painted by ::after over a dark outline. Without
// it, the outgoing words dissolve as a solid block of ink.
function freezeLetters(source: HTMLElement, photo: HTMLElement) {
  const view = getComputedStyle(source, "::after");
  if (view.content === "none" || view.display === "none") return;
  const letters = document.createElement("span");
  copyPaint(letters, view);
  letters.textContent = source.dataset.text ?? "";
  photo.append(letters);
}

// Words of a picture are copied. Its shapes would only leave empty boxes, and
// one picture can hold hundreds of them.
const wordless = (source: Element) =>
  source instanceof SVGElement &&
  !source.closest("text") &&
  !source.querySelector("text");

function freeze(source: Element): HTMLElement | undefined {
  if (wordless(source) && !(source instanceof SVGSVGElement)) return undefined;
  const style = getComputedStyle(source);
  if (style.display === "none" || style.visibility === "hidden")
    return undefined;
  if (source instanceof HTMLVideoElement) {
    const frame = lastFrame(source);
    if (frame) copyPaint(frame, style);
    return frame;
  }
  if (source instanceof HTMLCanvasElement) {
    const frame = titlePicture(source);
    copyPaint(frame, style);
    return frame;
  }
  // Preserve the vector lettering and its gradients during the exit dissolve.
  if (source instanceof SVGSVGElement && source.matches(".session-success")) {
    const frame = document.createElement("div");
    copyPaint(frame, style);
    const clone = source.cloneNode(true);
    if (!(clone instanceof SVGSVGElement)) return undefined;
    for (const gradient of clone.querySelectorAll("[id]")) {
      for (const shape of clone.querySelectorAll(
        '[fill="url(#' + gradient.id + ')"]',
      ))
        shape.setAttribute("fill", "url(#outgoing-" + gradient.id + ")");
      gradient.id = "outgoing-" + gradient.id;
    }
    frame.append(clone);
    return frame;
  }
  const photo = document.createElement(
    source instanceof HTMLImageElement ? "img" : "div",
  );
  if (photo instanceof HTMLImageElement && source instanceof HTMLImageElement)
    photo.src = source.src;
  copyPaint(photo, style);
  if (wordless(source)) return photo;
  // Result pictures and their shading occupy ::before. Omitting that
  // surface would uncover the previous scene during the exit dissolve.
  const lighting = source.matches("#backdrop, #failure, #awardArt");
  if (lighting) freezeLight(source, photo, "::before");
  for (const child of source.childNodes) {
    if (child instanceof Text) photo.append(child.data);
    if (child instanceof Element) {
      const layer = freeze(child);
      // Let a following cut change the song's failure words on their own.
      if (layer && child.matches("#failure > :is(b, small)"))
        layer.dataset.caption = child.localName;
      if (layer) photo.append(layer);
    }
  }
  if (source instanceof HTMLElement && source.dataset.text)
    freezeLetters(source, photo);
  if (lighting) freezeLight(source, photo, "::after");
  return photo;
}

export function sceneStill(screen: HTMLElement) {
  const still = document.createElement("div");
  still.className = "scene-frame";
  still.style.backgroundImage = getComputedStyle(screen).backgroundImage;
  still.style.setProperty(
    "--lcd-shade",
    getComputedStyle(screen, "::after").boxShadow,
  );
  const result = screen.querySelector("#failure, #awardArt:not([hidden])");
  if (result) {
    const card = freeze(result);
    if (card) {
      still.append(card);
      return still;
    }
  }
  const backdrop = screen.querySelector("#backdrop")!;
  const art = freeze(backdrop)!;
  still.append(art);
  for (const child of screen.children) {
    if (
      child === backdrop ||
      child.hasAttribute("hidden") ||
      child.matches(
        "video, .scene-cut, .title-card, .light-guide, .lyric, #queued",
      ) ||
      !child.hasChildNodes()
    )
      continue;
    const layer = freeze(child);
    if (layer && child.id === "stage") layer.dataset.oldStage = "";
    if (layer) still.append(layer);
  }
  return still;
}
