// Freeze only the visible parts of the outgoing LCD, before update() paints
// new counters and cues. No live controls, duplicate ids or cloned players.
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
  "border-radius",
  "background",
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

function freeze(source: Element): HTMLElement | undefined {
  const style = getComputedStyle(source);
  if (style.display === "none" || style.visibility === "hidden")
    return undefined;
  if (source instanceof HTMLVideoElement) return lastFrame(source);
  const photo = document.createElement(
    source instanceof HTMLImageElement ? "img" : "div",
  );
  if (photo instanceof HTMLImageElement && source instanceof HTMLImageElement)
    photo.src = source.src;
  copyPaint(photo, style);
  for (const child of source.childNodes) {
    if (child instanceof Text) photo.append(child.data);
    if (child instanceof Element) {
      const layer = freeze(child);
      if (layer) photo.append(layer);
    }
  }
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
  const backdrop = screen.querySelector("#backdrop")!;
  const art = freeze(backdrop)!;
  for (const pseudo of ["::before", "::after"]) {
    const view = getComputedStyle(backdrop, pseudo);
    if (view.content === "none") continue;
    const light = document.createElement("div");
    copyPaint(light, view);
    art.append(light);
  }
  still.append(art);
  for (const child of screen.children) {
    if (
      child === backdrop ||
      child.hasAttribute("hidden") ||
      child.matches("video, .scene-cut, .light-guide, #queued") ||
      !child.hasChildNodes()
    )
      continue;
    const layer = freeze(child);
    if (layer) still.append(layer);
  }
  return still;
}
