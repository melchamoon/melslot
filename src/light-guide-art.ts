import {
  blankNames,
  blanks,
  type Blank,
  type BlankName,
} from "./light-guide-blanks.ts";
import { drawBurst, glints } from "./light-guide-burst.ts";
import { tint } from "./light-guide-paint.ts";
import {
  layer,
  finishGuide,
  mountEngraving,
  type Etcher,
  type FinishedLayer,
} from "./light-guide-finish.ts";
import type { GuideTone } from "./guide-timing.ts";
import EtchingWorker from "./light-guide-worker.ts?worker&inline";

// The blanks are independent of the outcome. They are ready before the first
// lever, so the lever only copies pixels and tints the colored plate.
const drawn: Partial<Record<BlankName, HTMLCanvasElement>> = {};
function draw(name: BlankName) {
  const plate = layer(name);
  const ctx = plate.getContext("2d");
  if (ctx) blanks[name](ctx);
  return plate;
}
const blank = (name: BlankName) => (drawn[name] ??= draw(name));

let hired: Worker | undefined;
const etcher: Etcher = {
  hire: () => (hired ??= new EtchingWorker()),
  discard() {
    hired?.terminate();
    hired = undefined;
  },
};

function engraving(tone: GuideTone, white?: HTMLCanvasElement) {
  const prism = layer("guide-prism");
  const lines = white ?? blank("guide-core");
  if (!white) delete drawn["guide-core"];
  const color = prism.getContext("2d");
  const core = white ? null : lines.getContext("2d");
  if (color) {
    color.drawImage(blank("guide-mask"), 0, 0);
    tint(color, tone);
  }
  return { tone, prism, lines, color, core, ready: false };
}

let plates: ReturnType<typeof engraving> | undefined;
let spectrum: HTMLCanvasElement | undefined;
let prize: HTMLCanvasElement | undefined;
let stars: HTMLElement[] | undefined;

function prizeBurst() {
  const plate = layer("guide-burst");
  const ctx = plate.getContext("2d");
  if (ctx) drawBurst(ctx, false);
  return plate;
}

const canEtch = () =>
  typeof OffscreenCanvas !== "undefined" && typeof Worker !== "undefined";
// The first plate takes the white lines with it. Nothing asks for new ones.
const wanted = (name: BlankName) =>
  !drawn[name] && !(name === "guide-core" && plates);

// One step per task keeps startup responsive.
function drawBlanks() {
  setTimeout(() => {
    const name = blankNames.find(wanted);
    if (!name) return;
    blank(name);
    drawBlanks();
  });
}
/**
 * Draws the blanks away from the page, where the traced lines alone could stall
 * it. A lever arriving earlier draws whatever is still missing itself.
 */
export function prepareLightGuide() {
  if (!canEtch()) return drawBlanks();
  try {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = ({ data: { name, pixels } }: MessageEvent<Blank>) => {
      if (!wanted(name)) return;
      const plate = layer(name);
      const ctx = plate.getContext("2d");
      if (ctx) update(ctx, pixels);
      drawn[name] = plate;
    };
    const worker = etcher.hire();
    worker.addEventListener("error", drawBlanks, { once: true });
    worker.postMessage(undefined, [port2]);
  } catch {
    drawBlanks();
  }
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
  const burst = session ? blank("guide-burst") : (prize ??= prizeBurst());
  const current = blank("guide-current");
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
    canEtch() ? etcher : undefined,
    !!foil,
  );
}
