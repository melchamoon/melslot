import { engrave, guideWidth, guideHeight } from "./light-guide-paint.ts";
import type { GuideTone } from "./guide-timing.ts";

// No game state, animation clock or mounted canvases cross this boundary.
self.onmessage = ({
  data,
}: MessageEvent<{ tone: GuideTone; white: boolean }>) => {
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
  // Freeze the two freshly rendered surfaces before the worker exits.
  // A transferred GPU texture can still be empty on a cold renderer.
  const plates = [color.getImageData(0, 0, guideWidth, guideHeight).data];
  if (core) plates.push(core.getImageData(0, 0, guideWidth, guideHeight).data);
  self.postMessage(plates, { transfer: plates.map((pixels) => pixels.buffer) });
};
