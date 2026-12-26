// The notes that DUAL BONUS adds to its own medals while it pays them out. A
// clear glass lies over the film and moves only in a game that adds some.
import { beat } from "./audio.ts";
import { holdMedals } from "./cabinet-readout.ts";
import { $, element } from "./dom.ts";
import { driveFrame } from "./drive-frame.ts";
import type { GameState } from "./engine/types.ts";
import { wordless } from "./sky/faces.ts";
import { type Glass, openGlass, sync } from "./sky/glass.ts";
import { stageHeight, stageWidth } from "./sky/gl.ts";
import { createNotes, type Notes } from "./sky/notes.ts";

const layer = document.createElement("div");
layer.id = "driveNotes";
layer.setAttribute("aria-hidden", "true");
element(".lcd").append(layer);
const cabinet = element("main");
const panel = $("panel");
const count = $("count");
const lessMotion = matchMedia("(prefers-reduced-motion: reduce)");
/** The flight has faded out by then. */
const openMs = 500;

type Seen = {
  game: GameState;
  ledger: GameState["legend"];
  spin: GameState["spin"];
  order: readonly number[];
};
let seen: Seen | undefined;
let show: { glass: Glass; notes: Notes; ready: boolean } | undefined;
let opening: ReturnType<typeof setTimeout> | undefined;
let request = 0;
let playing = false;

const playable = () =>
  !document.hidden && !panel.open && !cabinet.hasAttribute("data-calm");

/** The digits of the readout in the units of the stage. */
function aim() {
  const digits = count.querySelector("[data-digit]") ?? count;
  const from = layer.getBoundingClientRect();
  const to = digits.getBoundingClientRect();
  const unit = stageWidth / (from.width || stageWidth);
  return {
    x: Math.min(stageWidth, (to.x + to.width / 2 - from.x) * unit),
    y: Math.min(stageHeight, (to.y + to.height / 2 - from.y) * unit),
    height: to.height * unit * 0.8,
  };
}
function open() {
  const glass = openGlass(layer, {
    words: wordless,
    clear: true,
    beat: () => (seen ? beat(seen.game) : { phase: 0, ms: 400 }),
    lost() {
      close();
      if (seen) open();
    },
  });
  layer.toggleAttribute("data-plain", !glass);
  if (!glass) return;
  const { world } = glass;
  const notes = createNotes(world, {
    aim,
    hold: holdMedals,
    arrive() {
      if (!world.calm)
        count
          .querySelector(".medal-digits")
          ?.animate([{ scale: 1.24 }, { scale: 1 }], {
            duration: 340,
            easing: "cubic-bezier(0.2, 0.7, 0.3, 1)",
          });
    },
    shine(tier) {
      if (tier) cabinet.dataset.award = tier;
      else delete cabinet.dataset.award;
    },
  });
  const own = { glass, notes, ready: false };
  show = own;
  void world.ready.then(() => {
    if (world.painter.lost) return;
    own.ready = true;
    glass.canvas.dataset.ready = "";
  });
}
function close() {
  clearTimeout(opening);
  cancelAnimationFrame(request);
  request = 0;
  playing = false;
  if (!show) return;
  show.notes.rest();
  show.glass.close();
  show = undefined;
  delete layer.dataset.on;
}

function frame(now: number) {
  request = 0;
  if (!show) return;
  const { glass, notes } = show;
  const { world } = glass;
  sync(world, now);
  notes.step();
  glass.begin();
  notes.drawLight();
  world.grains.draw(world.painter);
  notes.drawNumber();
  glass.end();
  if (notes.idle) delete layer.dataset.on;
  else request = requestAnimationFrame(frame);
}
function wake() {
  if (!show) return undefined;
  const { glass, notes } = show;
  glass.world.calm = lessMotion.matches;
  sync(glass.world);
  layer.dataset.on = "";
  if (!request) request = requestAnimationFrame(frame);
  return notes;
}
/** The readout alone shows the medals, for a menu or after a reload. */
function rest() {
  playing = false;
  if (!show || layer.dataset.on === undefined) return;
  wake()?.rest();
}

/** Compares the game with what was shown and plays only the difference. */
export function showDrive(s: GameState) {
  const paying = s.parody ? undefined : driveFrame(s);
  if (!paying) {
    delete cabinet.dataset.drive;
    if (seen) close();
    seen = undefined;
    return;
  }
  cabinet.dataset.drive = "payout";
  layer.toggleAttribute("data-gain", !!paying.gain);
  const { legend: ledger, spin } = s;
  const last = seen?.ledger === ledger ? seen : undefined;
  const missing = [0, 1, 2].filter((reel) => !last?.order.includes(reel));
  const order = spin ? [...spin.stopped] : [...(last?.order ?? []), ...missing];
  if (!seen) opening = setTimeout(open, openMs);
  seen = { game: s, ledger, spin, order };
  if (!last || !playable()) return rest();
  const stops = order.length;
  const before = last.order.length;
  if (last.spin === spin && before === stops) return;
  if (!show?.ready) return;
  const amount = spin ? spin.value : paying.gain;
  if (last.spin !== spin && spin) {
    playing = false;
    if (layer.dataset.on !== undefined) wake()?.finish();
  } else if (amount && stops === before + 1) {
    playing = true;
    const reel = order[before];
    if (spin) wake()?.charge(reel, stops, amount);
    else wake()?.award(reel, amount);
  } else rest();
}
/** The stop has just been struck here, so the cabinet stays quiet. */
export const drivePlays = () => playing;

document.addEventListener("visibilitychange", () => {
  if (document.hidden) rest();
});
panel.addEventListener("toggle", () => {
  if (panel.open) rest();
});
