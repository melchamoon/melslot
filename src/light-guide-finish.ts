import type { GuideTone } from "./guide-timing.ts";
import { hologram } from "./light-guide-hologram.ts";
import {
  reflection,
  engrave,
  guideWidth,
  guideHeight,
} from "./light-guide-paint.ts";
import { silhouette } from "./light-guide-lines.ts";

export type FinishedLayer = HTMLCanvasElement | Uint8ClampedArray<ArrayBuffer>;
type Paint = (
  prism: FinishedLayer,
  core?: FinishedLayer,
  shine?: FinishedLayer,
) => void;

// Both engraved layers cross the middle scanline. Reject an incomplete
// hand-off before either canvas can lose the lever's first light.
function hasStroke(pixels: Uint8ClampedArray | undefined) {
  const row = guideWidth * 4;
  if (
    !(pixels instanceof Uint8ClampedArray) ||
    pixels.length !== row * guideHeight
  )
    return false;
  const middle = row * Math.floor(guideHeight / 2);
  for (let i = middle + 3; i < middle + row; i += 4) if (pixels[i]) return true;
  return false;
}

export function layer(name: string) {
  const surface = document.createElement("canvas");
  surface.className = name;
  surface.width = guideWidth;
  surface.height = guideHeight;
  return surface;
}

// Keep the dark glass under the face steady. Only the shared light from
// the grooves, their white filament and the moving reflection switches off.
export function mountEngraving(
  plate: HTMLDivElement,
  prism: HTMLCanvasElement,
  core: HTMLCanvasElement,
  current?: HTMLCanvasElement,
) {
  const ns = "http://www.w3.org/2000/svg";
  const shade = document.createElementNS(ns, "svg");
  shade.setAttribute("class", "guide-shade");
  shade.setAttribute("viewBox", "0 0 960 540");
  shade.setAttribute("preserveAspectRatio", "none");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", silhouette);
  shade.append(path);

  // Create one animation target per presentation. A worker reply replaces
  // only pixels inside the group, so it cannot rephase the three lights.
  const light = document.createElement("div");
  light.className = "guide-engraving";
  light.append(prism, core);
  if (current) light.append(current);
  plate.append(shade, light);
}

// Old WebViews and restrictive script policies can still get the same
// engraving. Keep each drawing pass off the lever and yield between passes.
function inFrames(
  tone: GuideTone,
  white: boolean,
  paint: Paint,
  foil: boolean,
) {
  const prism = layer("guide-prism");
  const lines = white ? layer("guide-core") : undefined;
  const color = prism.getContext("2d");
  const core = lines?.getContext("2d") ?? null;
  if (!color || (lines && !core)) return undefined;
  const shine = foil ? layer("guide-current") : undefined;
  const ctx = shine?.getContext("2d");
  function* draw() {
    if (color) yield* engrave(color, core, tone);
    if (ctx) {
      yield;
      reflection(ctx);
      yield;
      yield* hologram(ctx);
    }
  }
  const pass = draw();
  function step() {
    const until = performance.now() + 3;
    do {
      if (pass.next().done) return paint(prism, lines, ctx ? shine : undefined);
    } while (performance.now() < until);
    frame = requestAnimationFrame(step);
  }
  let frame = requestAnimationFrame(step);
  return () => cancelAnimationFrame(frame);
}

/** The worker between two plates. Ending it after each one stalls the page. */
export type Etcher = { hire: () => Worker; discard: () => void };

export function finishGuide(
  tone: GuideTone,
  white: boolean,
  paint: Paint,
  etcher?: Etcher,
  foil = false,
) {
  if (!etcher) return inFrames(tone, white, paint, foil);
  const { hire, discard } = etcher;
  let worker: Worker | undefined;
  let cancelFrame: (() => void) | undefined;

  // A worker that has not answered yet would hand its plates to the next one.
  function stop() {
    if (worker) discard();
    worker = undefined;
    cancelFrame?.();
  }
  function fallback() {
    stop();
    cancelFrame = inFrames(tone, white, paint, foil);
  }
  function receive({ data }: MessageEvent<Uint8ClampedArray<ArrayBuffer>[]>) {
    if (!worker) return;
    const shine = foil ? data.pop() : undefined;
    if (foil && !hasStroke(shine)) return fallback();
    const [prism, lines] = data;
    if (!hasStroke(prism) || (white && !hasStroke(lines))) return fallback();
    worker = undefined;
    paint(prism, lines, shine);
  }
  try {
    worker = hire();
    worker.onmessage = receive;
    worker.onmessageerror = () => {
      if (worker) fallback();
    };
    worker.onerror = (event) => {
      event.preventDefault();
      if (worker) fallback();
    };
    worker.postMessage(foil ? { tone, white, foil } : { tone, white });
  } catch {
    fallback();
  }
  return stop;
}
