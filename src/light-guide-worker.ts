import { blankNames, blanks, type Blank } from "./light-guide-blanks.ts";
import { hologram } from "./light-guide-hologram.ts";
import {
  reflection,
  engrave,
  guideWidth,
  guideHeight,
} from "./light-guide-paint.ts";
import type { GuideTone } from "./guide-timing.ts";

const picture = (ctx: OffscreenCanvasRenderingContext2D) =>
  ctx.getImageData(0, 0, guideWidth, guideHeight).data;

/** Draws the layers that every plate shares, a message each. */
function prepare(port: MessagePort) {
  for (const name of blankNames) {
    const surface = new OffscreenCanvas(guideWidth, guideHeight);
    const ctx = surface.getContext("2d", { willReadFrequently: true });
    if (!ctx) continue;
    blanks[name](ctx);
    const blank: Blank = { name, pixels: picture(ctx) };
    port.postMessage(blank, [blank.pixels.buffer]);
  }
  port.close();
}

// No game state, animation clock or mounted canvases cross this boundary.
type Order = { tone: GuideTone; white: boolean; foil?: boolean };
self.onmessage = ({ data, ports: [port] }: MessageEvent<Order>) => {
  // The page keeps the answers to its plates apart from this one.
  if (port) return prepare(port);
  const prism = new OffscreenCanvas(guideWidth, guideHeight);
  const lines = data.white
    ? new OffscreenCanvas(guideWidth, guideHeight)
    : undefined;
  const color = prism.getContext("2d", { willReadFrequently: true });
  const core = lines?.getContext("2d", { willReadFrequently: true }) ?? null;
  if (!color || (lines && !core)) return self.postMessage([]);
  const pass = engrave(color, core, data.tone);
  while (!pass.next().done) {
    // No need to yield frames in this dedicated worker.
  }
  // Freeze the freshly rendered surfaces before the worker exits.
  // A transferred GPU texture can still be empty on a cold renderer.
  const plates = [picture(color)];
  if (core) plates.push(picture(core));
  if (data.foil) {
    const shine = new OffscreenCanvas(guideWidth, guideHeight);
    const ctx = shine.getContext("2d", { willReadFrequently: true });
    if (!ctx) return self.postMessage([]);
    reflection(ctx);
    const foil = hologram(ctx);
    while (!foil.next().done) {
      // Only the main-thread fallback yields between strips.
    }
    plates.push(picture(ctx));
  }
  self.postMessage(plates, { transfer: plates.map((pixels) => pixels.buffer) });
};
