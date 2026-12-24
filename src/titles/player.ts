import { element } from "../dom.ts";
import { createLadder, pace } from "../pace.ts";
import { drawing, visible } from "../picture-quality.ts";
import { drawsInSoftware } from "./gl.ts";
import { glyphMaker, glyphsOf, loadFonts, type GlyphName } from "./glyphs.ts";
import { clamp } from "./math.ts";
import { shaking } from "./motion.ts";
import { createRenderer, type Renderer } from "./renderer.ts";
import type { Scene } from "./stage.ts";
import { titleNames, titles, type TitleName } from "./titles.ts";

const lcd = element(".lcd");
const canvas = blank();
const widest = 1600;
/** Share of the width at which a title is drawn just to warm up the driver. */
const rehearsal = 1 / 8;
type Draw = (t: number, calm: boolean) => void;
const ready = new Map<TitleName, Draw>();
/** The next title starts from the resolution that worked. */
const ladder = createLadder();
let clock: ReturnType<typeof pace> | undefined;
// A context can be lost and restored while its titles are still being built.
let build = 0;
/** The title that has the canvas. */
let current: { paint: () => void; stop: () => void } | undefined;
/** The title of a card that stays. It gets ready before the others. */
let kept: { name: TitleName; begin: () => void } | undefined;

function blank() {
  const made = document.createElement("canvas");
  made.setAttribute("aria-hidden", "true");
  return made;
}

// Asking for the width while the page is changing would lay it out twice.
let across: number | undefined;
new ResizeObserver(() => (across = lcd.clientWidth)).observe(lcd);

function resize() {
  const pixels = (across ??= lcd.clientWidth) * devicePixelRatio;
  const width = Math.min(widest, Math.round(pixels) || widest);
  if (canvas.width === width) return;
  canvas.width = width;
  canvas.height = Math.round((width * 9) / 16);
}

async function prepare(gl: WebGL2RenderingContext) {
  const own = ++build;
  const [renderer] = await Promise.all([createRenderer(gl), loadFonts()]);
  if (!renderer || own !== build) return false;
  void drawAll(gl, renderer, own);
  return true;
}

/** Draws the letters and then each title once, one after the other. */
async function drawAll(
  gl: WebGL2RenderingContext,
  { stage, add, frame }: Renderer,
  own: number,
) {
  const density = () => canvas.width / (across || canvas.width);
  // A picture waits for the one before it, which keeps a title in step with its
  // fanfare on a slow graphics chip.
  const timing = (clock = pace(gl, {
    ladder,
    scales: [1, 0.8, 0.64, 0.5],
    sharp: () => visible / density(),
  }));
  const { shape, close } = glyphMaker();
  const made = new Set<GlyphName>();
  const next = () =>
    kept && !ready.has(kept.name)
      ? kept.name
      : titleNames.find((name) => !ready.has(name));
  try {
    for (let name = next(); name; name = next()) {
      const { letters, compose, shakes }: Scene = titles[name];
      for (const glyph of glyphsOf(letters)) {
        if (made.has(glyph.name)) continue;
        const drawn = await shape(glyph);
        if (own !== build || !drawn) return;
        add(glyph.name, drawn);
        made.add(glyph.name);
      }
      const paint = compose(stage);
      const render = (time: number, calm: boolean, scale: number) =>
        frame(() => paint(time), {
          time,
          calm,
          shake: calm ? { x: 0, y: 0 } : shaking(time, shakes),
          scale,
        });
      // One still picture has no time to lose.
      const draw: Draw = (time, calm) =>
        render(
          time,
          calm,
          calm && drawing.quality !== "light" ? 1 : timing.scale,
        );
      ready.set(name, draw);
      // The driver finishes its programs on their first use. Use them now
      // instead of on the lever, and give the canvas back to its title. Nobody
      // sees these pictures, so only the last one gets the size for the show.
      resize();
      render(1, false, next() ? rehearsal : timing.scale);
      current?.paint();
      if (kept?.name === name) kept.begin();
      // Titles can share all of their letters. Each still gets its own task.
      await new Promise((resolve) => setTimeout(resolve));
      if (own !== build) return;
    }
  } finally {
    close();
  }
}

/**
 * Gets the titles ready in the background. Until then they are plain text.
 * Answers whether this device draws them at all, before the first is ready.
 */
export async function prepareTitles() {
  const gl = canvas.getContext("webgl2", {
    antialias: false,
    depth: false,
    // Software drawing could not keep up with the fanfare.
    failIfMajorPerformanceCaveat: true,
  });
  if (!gl || drawsInSoftware(gl)) return false;
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    build++;
    ready.clear();
    current?.stop();
    // Uncovers the plain words.
    canvas.remove();
  });
  canvas.addEventListener("webglcontextrestored", () => void prepare(gl));
  return prepare(gl);
}

// The picture behind shakes with the letters, a little less than they do. It
// grows just enough to keep its edges out of sight.
function tremble(
  { seconds, shakes }: Scene,
  ground: Iterable<Element>,
  elapsed: number,
) {
  const share = 0.6;
  const settled = 1.2;
  const last = Math.max(...shakes.map(([at]) => at + settled));
  const duration = Math.min(seconds, last) * 1000;
  if (elapsed >= duration) return [];
  const frames = Math.round((duration * 60) / 1000);
  const keyframes = Array.from({ length: frames + 1 }, (_, i) => {
    const t = ((i / frames) * duration) / 1000;
    const { x, y, force } = shaking(t, shakes);
    const move = `${(x * share * 100) / 16}%, ${(-y * share * 100) / 9}%`;
    const scale = 1 + (2 * force * share) / 9;
    return { transform: `translate(${move}) scale(${scale})` };
  });
  return Array.from(ground, (picture) => {
    // Added on top of any camera move.
    const shake = picture.animate(keyframes, { duration, composite: "add" });
    shake.currentTime = elapsed;
    return shake;
  });
}

/** A title that holds still would keep the quality it was drawn in. */
export function repaintTitle() {
  current?.paint();
}

/** A still copy of a title. */
export function titlePicture(source: HTMLCanvasElement) {
  const copy = blank();
  copy.width = source.width;
  copy.height = source.height;
  // The canvas only holds a picture until the end of the task that drew it.
  if (source === canvas) current?.paint();
  copy.getContext("2d")?.drawImage(source, 0, 0);
  return copy;
}

export type Play = {
  /** Milliseconds since the title began. */
  elapsed?: (now: number) => number;
  /** Holds one picture where motion is unwelcome. */
  calm?: boolean;
  /** The pictures that shake along with the letters. */
  ground?: Iterable<Element>;
};
/** Plays a title. Returns nothing while the title is not ready. */
export function playTitle(
  name: TitleName,
  { elapsed, calm = false, ground = lcd.querySelectorAll("#backdrop") }: Play,
) {
  const draw = ready.get(name);
  if (!draw) return undefined;
  // A card that still leaves keeps the last picture of its own title.
  if (canvas.isConnected) canvas.replaceWith(titlePicture(canvas));
  current?.stop();
  resize();

  const scene: Scene = titles[name];
  const began = performance.now();
  const since = elapsed ?? ((now) => now - began);
  const moment = (now: number) => clamp(since(now) / 1000, 0, scene.seconds);
  let t = calm ? scene.pose : moment(began);
  let request = 0;
  const shakes = calm ? [] : tremble(scene, ground, t * 1000);
  const own = (current = {
    paint: () => draw(t, calm),
    stop: () => {
      cancelAnimationFrame(request);
      for (const shake of shakes) shake.cancel();
      if (current === own) current = undefined;
    },
  });
  // The canvas still holds the picture of the title before.
  own.paint();
  if (!calm) {
    const step = (now: number) => {
      // Its card is gone.
      if (!canvas.isConnected) return own.stop();
      t = moment(now);
      const over = t === scene.seconds;
      if (!over) request = requestAnimationFrame(step);
      if (!over && clock?.busy()) return;
      own.paint();
      clock?.sent();
    };
    ladder.begin();
    request = requestAnimationFrame(step);
  }
  return { canvas, stop: own.stop };
}

/**
 * Begins the title of a card that stays: at once or as soon as it is ready,
 * and again when the graphics driver comes back.
 */
export function keepTitle(name: TitleName, begin: () => void) {
  kept = { name, begin };
  if (ready.has(name)) begin();
}
