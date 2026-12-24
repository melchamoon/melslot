// One canvas of the glass with its world. The stages in the sky fill the glass
// with it, and DUAL BONUS lays it over the film.
import { createLadder, pace } from "../pace.ts";
import { drawing, visible } from "../picture-quality.ts";
import type { Words } from "./faces.ts";
import { pressed } from "./press.ts";
import * as sound from "./sound.ts";
import { createPainter, sizeCanvas } from "./gl.ts";
import { createWorld, type World } from "./world.ts";

// A drawn frame reaches the eye about this much later, in ms.
const lag = 30;
/** Shares of the width, from the best picture to the lightest. */
const scales = [1, 0.75, 0.75 ** 2, 0.75 ** 3] as const;
/** The next stage starts from the size that worked. */
const ladder = createLadder();
/** The browser may take the picture away. Do not insist forever. */
let losses = 0;
/** Sharp on a phone. */
const density = () => Math.min(2.5, devicePixelRatio);
/** Never more pixels than the pictures have. */
const widthIn = (room: HTMLElement, scale: number) =>
  Math.min(1280, room.clientWidth * density() * scale || 780);
/** Canvases between two stages, by whether the page behind stays in sight. */
const resting = new Map<boolean, HTMLCanvasElement>();
function takeCanvas(clear: boolean) {
  const rested = resting.get(clear);
  resting.delete(clear);
  if (rested && !rested.getContext("webgl2")?.isContextLost()) return rested;
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  return canvas;
}
/**
 * Draws one unseen picture on each kind of canvas. The first context and the
 * first use of its programs would otherwise stall the lever that opens a stage.
 */
export async function prepareGlass(room: HTMLElement) {
  for (const clear of [false, true]) {
    // The titles use the same moments to get ready.
    await new Promise((resolve) => setTimeout(resolve));
    if (resting.has(clear)) continue;
    const canvas = takeCanvas(clear);
    const width = widthIn(room, drawing.quality === "light" ? scales[3] : 1);
    sizeCanvas(canvas, width);
    const painter = createPainter(canvas, clear);
    if (!painter) return;
    await painter.settled;
    painter.resize(width);
    painter.rehearse();
    await painter.idle();
    if (!painter.lost && !resting.has(clear)) resting.set(clear, canvas);
    painter.dispose();
  }
}

type Look = {
  words: Words;
  /** The page behind the canvas stays in sight. */
  clear?: boolean;
  beat: () => { phase: number; ms: number };
  /** The pictures are gone. This glass is of no use any more. */
  lost: () => void;
};

export function openGlass(
  layer: HTMLElement,
  { words, clear = false, beat, lost }: Look,
) {
  if (losses > 2) return undefined;
  const canvas = takeCanvas(clear);
  const { playAt, strike, hush, mute } = sound;
  const world = createWorld(
    canvas,
    { playAt, strike, hush, mute, held: pressed, beat },
    words,
    clear,
  );
  if (!world) return undefined;
  layer.prepend(canvas);
  const gl = canvas.getContext("webgl2");
  const timing =
    gl && pace(gl, { ladder, scales, sharp: () => visible / density() });
  ladder.begin();
  const wanted = () => timing?.scale ?? 1;
  let scale = wanted();
  // The layer fills its parent, and has no size while it is still hidden.
  const room = layer.parentElement ?? layer;
  const resize = () => {
    scale = wanted();
    world.painter.resize(widthIn(room, scale));
  };
  const size = new ResizeObserver(resize);
  size.observe(room);
  const open = new AbortController();
  const onLost = () => {
    losses++;
    lost();
  };
  canvas.addEventListener("webglcontextlost", onLost, { signal: open.signal });
  return {
    canvas,
    world,
    /** A slow device gets a smaller picture instead of a slow one. */
    begin() {
      if (scale !== wanted()) resize();
      world.begin();
    },
    end() {
      world.end();
      timing?.sent();
    },
    close() {
      open.abort();
      size.disconnect();
      canvas.remove();
      delete canvas.dataset.ready;
      if (!world.painter.lost) resting.set(clear, canvas);
      world.dispose();
    },
  };
}
export type Glass = NonNullable<ReturnType<typeof openGlass>>;

/** Brings the stage clock up to a moment, also between two frames. */
export function sync(world: World, now = performance.now()) {
  return world.advance(Math.max(world.time, now / 1000), now + lag);
}
