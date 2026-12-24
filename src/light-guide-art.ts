import { drawBurst, glints } from "./light-guide-burst.ts";
import { reflection, tint, whiteLines } from "./light-guide-paint.ts";
import {
  layer,
  finishGuide,
  mountEngraving,
  type Etcher,
  type FinishedLayer,
} from "./light-guide-finish.ts";
import type { GuideTone } from "./guide-timing.ts";
import EtchingWorker from "./light-guide-worker.ts?worker&inline";

// Every layer below is independent of the outcome. Draw them before the
// first lever, so the lever only copies pixels and tints the colored plate.
function whitePlate(name: string, core: boolean) {
  const plate = layer(name);
  const ctx = plate.getContext("2d");
  if (ctx) whiteLines(ctx, core);
  return plate;
}
function sweep() {
  const plate = layer("guide-current");
  const ctx = plate.getContext("2d");
  if (ctx) reflection(ctx);
  return plate;
}
function rays(session: boolean) {
  const canvas = layer("guide-burst");
  const ctx = canvas.getContext("2d");
  if (ctx) drawBurst(ctx, session);
  return { canvas, session };
}

let hired: Worker | undefined;
const etcher: Etcher = {
  hire: () => (hired ??= new EtchingWorker()),
  discard() {
    hired?.terminate();
    hired = undefined;
  },
};

let mask: HTMLCanvasElement | undefined;
let spare: HTMLCanvasElement | undefined;
function engraving(tone: GuideTone, white?: HTMLCanvasElement) {
  const prism = layer("guide-prism");
  const lines = white ?? spare ?? whitePlate("guide-core", true);
  if (!white) spare = undefined;
  const color = prism.getContext("2d");
  const core = white ? null : lines.getContext("2d");
  if (color) {
    color.drawImage((mask ??= whitePlate("guide-mask", false)), 0, 0);
    tint(color, tone);
  }
  return { tone, prism, lines, color, core, ready: false };
}

let plates: ReturnType<typeof engraving> | undefined;
let current: HTMLCanvasElement | undefined;
let spectrum: HTMLCanvasElement | undefined;
let burst: ReturnType<typeof rays> | undefined;
let stars: HTMLElement[] | undefined;

// One step per task keeps startup responsive. A lever arriving earlier
// draws whatever is still missing itself.
export function prepareLightGuide() {
  const steps = [
    () => (mask ??= whitePlate("guide-mask", false)),
    () => {
      if (!plates) spare ??= whitePlate("guide-core", true);
    },
    () => (current ??= sweep()),
    () => (burst ??= rays(true)),
  ];
  const next = () => {
    steps.shift()?.();
    if (steps.length) setTimeout(next);
  };
  setTimeout(next);
}

// Repaint the pixels, keeping the original nodes, animation start times
// and any pause applied by the reel clock. The same white lines suit all
// three tones, so only the colored plate changes on the next award.
function update(ctx: CanvasRenderingContext2D, image: FinishedLayer) {
  if (image instanceof Uint8ClampedArray) {
    const { width, height } = ctx.canvas;
    ctx.putImageData(new ImageData(image, width, height), 0, 0);
    return;
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "copy";
  ctx.drawImage(image, 0, 0);
}

export function drawLightGuide(plate: HTMLDivElement, tone: GuideTone) {
  if (!plates || plates.tone !== tone)
    plates = engraving(tone, plates?.ready ? plates.lines : undefined);
  const sheet = plates;
  const { prism, lines, color, core } = sheet;
  const session = tone !== "rainbow";
  if (burst?.session !== session) burst = rays(session);
  current ??= sweep();
  // Keep the cheap white sweep until the first engraving is ready.
  const trace =
    tone === "rainbow" ? (spectrum ?? layer("guide-current")) : current;
  const foil = tone === "rainbow" && !spectrum ? trace.getContext("2d") : null;
  foil?.drawImage(current, 0, 0);
  stars ??= glints();
  plate.append(burst.canvas);
  mountEngraving(plate, prism, lines, trace);
  plate.append(...stars);
  if (sheet.ready || !color) return undefined;
  return finishGuide(
    tone,
    !!core,
    (full, white, shine) => {
      update(color, full);
      if (core && white) update(core, white);
      if (foil && shine) {
        update(foil, shine);
        spectrum = trace;
      }
      sheet.ready = true;
    },
    typeof OffscreenCanvas !== "undefined" && typeof Worker !== "undefined"
      ? etcher
      : undefined,
    !!foil,
  );
}
