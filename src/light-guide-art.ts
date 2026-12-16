import { drawBurst, glints } from "./light-guide-burst.ts";
import { firstLight, reflection } from "./light-guide-paint.ts";
import {
  layer,
  finishGuide,
  mountEngraving,
  type FinishedLayer,
} from "./light-guide-finish.ts";
import type { GuideTone } from "./guide-timing.ts";
import Etcher from "./light-guide-worker.ts?worker&inline";

function engraving(tone: GuideTone, white?: HTMLCanvasElement) {
  const prism = layer("guide-prism");
  const lines = white ?? layer("guide-core");
  const color = prism.getContext("2d");
  const core = white ? null : lines.getContext("2d");
  if (color) firstLight(color, core, tone);
  return { tone, prism, lines, color, core, ready: false };
}

let plates: ReturnType<typeof engraving> | undefined;
let current: HTMLCanvasElement | undefined;
let spectrum: HTMLCanvasElement | undefined;
let burst: HTMLCanvasElement | undefined;
let stars: HTMLElement[] | undefined;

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
  if (!plates || plates.tone !== tone) {
    if ((plates?.tone === "rainbow") !== (tone === "rainbow"))
      burst = undefined;
    plates = engraving(tone, plates?.ready ? plates.lines : undefined);
  }
  const sheet = plates;
  const { prism, lines, color, core } = sheet;
  if (!burst) {
    burst = layer("guide-burst");
    const ctx = burst.getContext("2d");
    if (ctx) drawBurst(ctx, tone !== "rainbow");
  }
  if (!current) {
    current = layer("guide-current");
    const ctx = current.getContext("2d");
    if (ctx) reflection(ctx);
  }
  // Keep the cheap white sweep until the first engraving is ready.
  const trace =
    tone === "rainbow" ? (spectrum ?? layer("guide-current")) : current;
  const foil = tone === "rainbow" && !spectrum ? trace.getContext("2d") : null;
  foil?.drawImage(current, 0, 0);
  stars ??= glints();
  plate.append(burst);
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
      ? () => new Etcher()
      : undefined,
    !!foil,
  );
}
