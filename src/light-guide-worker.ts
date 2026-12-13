import { engrave } from "./light-guide-paint.ts";
import type { GuideTone } from "./guide-timing.ts";

// No game state, animation clock or mounted canvases cross this boundary.
self.onmessage = ({
  data,
}: MessageEvent<{ tone: GuideTone; white: boolean }>) => {
  const prism = new OffscreenCanvas(960, 540);
  const lines = data.white ? new OffscreenCanvas(960, 540) : undefined;
  const color = prism.getContext("2d");
  const core = lines?.getContext("2d") ?? null;
  if (!color || (lines && !core)) return self.postMessage([]);
  const pass = engrave(color, core, data.tone);
  while (!pass.next().done) {
    // No need to yield frames in this dedicated worker.
  }
  const plates = [prism.transferToImageBitmap()];
  if (lines) plates.push(lines.transferToImageBitmap());
  self.postMessage(plates, { transfer: plates });
};
