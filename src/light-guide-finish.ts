import type { GuideTone } from "./guide-timing.ts";
import { engrave } from "./light-guide-paint.ts";

type Paint = (prism: CanvasImageSource, core?: CanvasImageSource) => void;

export function layer(name: string) {
  const surface = document.createElement("canvas");
  surface.className = name;
  surface.width = 960;
  surface.height = 540;
  return surface;
}

// Old WebViews and restrictive script policies can still get the same
// engraving. Keep each drawing pass off the lever and yield between passes.
function inFrames(tone: GuideTone, white: boolean, paint: Paint) {
  const prism = layer("guide-prism");
  const lines = white ? layer("guide-core") : undefined;
  const color = prism.getContext("2d");
  const core = lines?.getContext("2d") ?? null;
  if (!color || (lines && !core)) return undefined;
  const pass = engrave(color, core, tone);
  function step() {
    const until = performance.now() + 3;
    do {
      if (pass.next().done) return paint(prism, lines);
    } while (performance.now() < until);
    frame = requestAnimationFrame(step);
  }
  let frame = requestAnimationFrame(step);
  return () => cancelAnimationFrame(frame);
}

export function finishGuide(
  tone: GuideTone,
  white: boolean,
  paint: Paint,
  create?: () => Worker,
) {
  if (!create) return inFrames(tone, white, paint);
  let worker: Worker | undefined;
  let cancelFrame: (() => void) | undefined;

  function stop() {
    worker?.terminate();
    worker = undefined;
    cancelFrame?.();
  }
  function fallback() {
    stop();
    cancelFrame = inFrames(tone, white, paint);
  }
  function receive({ data }: MessageEvent<ImageBitmap[]>) {
    try {
      if (!worker) return;
      if (!data[0] || (white && !data[1])) return fallback();
      stop();
      paint(data[0], data[1]);
    } finally {
      for (const image of data) image.close();
    }
  }
  try {
    worker = create();
    worker.onmessage = receive;
    worker.onmessageerror = () => {
      if (worker) fallback();
    };
    worker.onerror = (event) => {
      event.preventDefault();
      if (worker) fallback();
    };
    worker.postMessage({ tone, white });
  } catch {
    fallback();
  }
  return stop;
}
