// Puts the SKY BONUS stage on the glass. Every call compares the saved game
// with what is already shown and plays only the difference, so a reload, a
// menu or a second paint can never repeat a show or give a result away.
import { beat } from "../audio.ts";
import { $, element } from "../dom.ts";
import { openSky, type SkyAmount, type SkyTurn } from "../engine/sky.ts";
import type { GameState } from "../engine/types.ts";
import { warmArt } from "./art.ts";
import { closingArt, createClosing } from "./closing.ts";
import { calls } from "./faces.ts";
import { createHud } from "./hud.ts";
import { createMine, mineArt } from "./mine.ts";
import { pressed } from "./press.ts";
import type { View } from "./scene.ts";
import * as sound from "./sound.ts";
import { createWorld, type World } from "./world.ts";
import { prepareSkySong } from "../zone-music.ts";
import "../styles/sky-stage.css";

const layer = document.createElement("div");
layer.id = "skyView";
layer.hidden = true;
const status = document.createElement("p");
status.setAttribute("role", "status");
layer.append(status);
element(".lcd").append(layer);
const cabinet = element("main");
const panel = $("panel");
const lessMotion = matchMedia("(prefers-reduced-motion: reduce)");

// A drawn frame reaches the eye about this much later, in ms.
const lag = 30;
const fadeMs = 320;

type Seen = {
  game: GameState;
  a?: SkyAmount;
  turn: SkyTurn | null;
  stops: number;
  order: readonly number[];
  view?: View;
};
type Parts = ReturnType<typeof assemble>;
type Show = {
  parts?: Parts;
  ready: boolean;
  /** What the player did before the pictures had arrived. */
  late?: () => void;
  relax: () => void;
  close: () => void;
};
let seen: Seen | undefined;
let show: Show | undefined;
let leaving: ReturnType<typeof setTimeout> | undefined;
let request = 0;
/** The browser may take the picture away. Do not insist forever. */
let losses = 0;

/** Stands in for the last game once only its total is saved. */
const idle: SkyTurn = { gains: [[], [], [], []], heat: 0, returns: false };
/** Nothing moves by itself during AUTO, behind a menu or in a hidden tab. */
const playable = () =>
  !document.hidden && !panel.open && !cabinet.hasAttribute("data-calm");

function open() {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  layer.prepend(canvas);
  void prepareSkySong().catch(() => undefined);
  const world =
    losses > 2
      ? undefined
      : createWorld(canvas, {
          playAt: sound.playAt,
          strike: sound.strike,
          hush: sound.hush,
          mute: sound.mute,
          held: pressed,
          beat: () => (seen ? beat(seen.game) : { phase: 0, ms: 400 }),
        });
  layer.toggleAttribute("data-plain", !world);
  if (!world) {
    canvas.remove();
    return { ready: false, relax() {}, close() {} } satisfies Show;
  }
  const parts = assemble(world);
  // Sharp on a phone, and never more pixels than the pictures have.
  let quality = 1;
  const resize = () => {
    const scale = Math.min(2.5, devicePixelRatio) * quality;
    world.painter.resize(Math.min(1280, layer.clientWidth * scale || 780));
  };
  const size = new ResizeObserver(resize);
  size.observe(layer);
  const own: Show = {
    parts,
    ready: false,
    /** A slow device gets a smaller picture instead of a slow one. */
    relax() {
      if (quality < 0.5) return;
      quality *= 0.75;
      resize();
    },
    close() {
      size.disconnect();
      canvas.remove();
      world.dispose();
    },
  };
  canvas.addEventListener("webglcontextlost", () => {
    if (show !== own) return;
    losses++;
    // Start again from the saved game.
    const covering = !layer.hidden && !leaving;
    hide();
    if (!covering || !seen?.a) return;
    appear(false);
    settle();
  });
  void Promise.all([world.ready, world.art.ask(mineArt)]).then(() => {
    if (world.painter.lost) return;
    own.ready = true;
    canvas.dataset.ready = "";
    void world.art.ask(closingArt);
    if (show !== own) return;
    const { late } = own;
    own.late = undefined;
    late?.();
  });
  return own;
}
function assemble(world: World) {
  const hud = createHud(world);
  const closing = createClosing(world, hud);
  return { world, hud, closing, scene: createMine(world, hud) };
}
/** Brings the stage clock up to a moment, also between two frames. */
function sync(world: World, now = performance.now()) {
  return world.advance(Math.max(world.time, now / 1000), now + lag);
}

function drop() {
  cancelAnimationFrame(request);
  request = 0;
  show?.close();
  show = undefined;
}
function hide() {
  clearTimeout(leaving);
  leaving = undefined;
  layer.hidden = true;
  layer.removeAttribute("data-leaving");
  layer.removeAttribute("data-motion");
  delete cabinet.dataset.sky;
  delete cabinet.dataset.skyHeat;
  status.textContent = "";
  drop();
}

/** Loads the stage while the blue sevens are still lining up. */
function prepare() {
  if (show && layer.hidden) return;
  hide();
  void warmArt(closingArt);
  show = open();
}

/** The zone looks over once the tubes have fired, whether it is or not. */
const over = ({ turn, stops }: View) => stops === 3 && !turn.load;

/** Reels in the order in which they were stopped. */
function orderOf({ spin }: GameState, a: SkyAmount) {
  if (spin) return [...spin.stopped];
  // The third stop clears the spin. Its reel is the one still missing.
  const known = seen?.turn === a.turn ? seen.order : [];
  return [...known, ...[0, 1, 2].filter((reel) => !known.includes(reel))];
}

/** Shows the present state as it is, without playing the way there. */
function settle() {
  const view = seen?.view;
  if (!view || !show?.parts) return report();
  if (!show.ready) {
    show.late = settle;
    return;
  }
  const { world, hud, scene, closing } = show.parts;
  sync(world);
  world.clear();
  world.still();
  closing.clear();
  hud.set(view.a.value);
  scene.rest(view);
  if (over(view)) closing.settle(view.a.value);
  report();
}

function pull(view: View, opening: boolean) {
  if (!show?.parts) return report();
  if (!show.ready) {
    show.late = () => pull(view, opening);
    return;
  }
  const { world, hud, scene, closing } = show.parts;
  sync(world);
  if (closing.open) {
    // Only a false end is ever followed by another lever.
    world.clear();
    hud.set(hud.goal);
    closing.revive();
  } else if (world.busy) {
    // The rest of a small show is cut short by the next game.
    world.clear();
    world.still();
    hud.set(view.a.value);
    scene.rest(view);
  } else sound.hush(0.24);
  if (opening) {
    // A booked zone may begin with games that nobody has seen.
    hud.set(view.a.value);
    scene.rest(view);
    hud.enter(view.a.left === 1 ? calls.light : calls.lead);
  }
  scene.lever(view);
  if (opening) {
    world.strike("title");
    world.strike("crash");
    world.flare([1, 1, 1], 0.5, 0.12);
    world.shake(18);
    world.wave(640, 330, 1.6);
  }
  report();
}
function stopReel(view: View, reel: number) {
  if (!show?.parts) return report();
  if (!show.ready) {
    // Too fast to follow. The result is what counts then.
    show.late = settle;
    return;
  }
  const { world, hud, scene } = show.parts;
  sync(world);
  hud.hurry();
  scene.stop(view, reel);
  report();
}

/** Brings the glass in line with the game. True while a stage covers it. */
export function showSky(s: GameState) {
  const { judge, amount, amountResult } = s;
  const covered = s.bonusNotice || s.resultNotice || s.bonusResult;
  if (judge?.step === "seven" && judge.kind === "blue" && !covered) {
    prepare();
    seen = { game: s, turn: null, stops: 0, order: [] };
    return false;
  }
  const known = seen?.game === s;
  let a = amount;
  if (!a && amountResult && !s.spin) {
    const { value } = amountResult;
    const last = known && seen?.a?.value === value ? seen.a : undefined;
    a = last ?? { ...openSky(), value, left: 0, turn: idle };
  }
  if (!a || covered) {
    leave(known);
    return false;
  }

  const prior = known ? seen : undefined;
  const stops = s.spin ? s.spin.stopped.length : 3;
  if (prior?.a === a && prior.turn === a.turn && prior.stops === stops)
    return true;
  const view: View = {
    a: structuredClone(a),
    turn: structuredClone(a.turn ?? idle),
    stops,
  };
  const order = orderOf(s, a);
  seen = { game: s, a, turn: a.turn, stops, order, view };
  appear(!!prior && playable());
  if (!prior || !playable()) settle();
  else if (prior.turn !== a.turn) {
    // A stop can only follow its own lever. Anything else is not play.
    if (stops) settle();
    else pull(view, !prior.a);
  } else if (stops === prior.stops + 1) stopReel(view, order[stops - 1]);
  else settle();
  return true;
}

function appear(fresh: boolean) {
  if (leaving || !show) {
    hide();
    show = open();
  }
  if (show?.parts)
    show.parts.world.calm =
      lessMotion.matches || cabinet.hasAttribute("data-calm");
  cabinet.dataset.sky = "";
  if (layer.hidden) {
    layer.toggleAttribute("data-motion", fresh);
    layer.hidden = false;
  }
  if (!request && show?.parts) request = requestAnimationFrame(frame);
}
function leave(known: boolean) {
  if (!known) seen = undefined;
  if (layer.hidden) {
    if (show) hide();
    return;
  }
  if (leaving) return;
  if (!known || !playable()) return hide();
  show?.parts?.world.clear();
  layer.dataset.leaving = "";
  delete cabinet.dataset.sky;
  delete cabinet.dataset.skyHeat;
  leaving = setTimeout(hide, fadeMs);
}

let clock = 0;
let slow = 0;
function frame(now: number) {
  request = requestAnimationFrame(frame);
  const gap = now - clock;
  clock = now;
  if (!show?.parts || !show.ready || panel.open) return;
  slow = Math.max(0, slow + (gap > 26 && gap < 200 ? 1 : -0.5));
  if (slow > 24) {
    slow = 0;
    show.relax();
  }
  const { world, hud, scene, closing } = show.parts;
  const dt = sync(world, now);
  const view = seen?.view;
  if (view && over(view) && !world.busy && !closing.open)
    closing.begin(view.a.value);
  scene.step(dt);
  closing.step(dt);
  hud.step(dt);
  world.begin();
  if (closing.share < 1) scene.draw();
  closing.draw();
  world.grains.draw(world.painter);
  hud.drawPops();
  hud.drawTotal();
  closing.drawCall();
  world.end();
  report();
}

/** What the glass says, in words and for the lamps around it. */
function report() {
  const view = seen?.view;
  if (!view) return;
  const { a, turn, stops } = view;
  const { world, hud, closing } = show?.parts ?? {};
  const busy = !!world?.busy;
  const state = closing?.open
    ? busy
      ? "closing"
      : "total"
    : stops < 3
      ? "play"
      : busy
        ? "show"
        : "rest";
  if (layer.dataset.state !== state) layer.dataset.state = state;
  const heat = String(stops < 3 ? turn.heat : 0);
  if (cabinet.dataset.skyHeat !== heat && !leaving)
    cabinet.dataset.skyHeat = heat;
  if (hud) {
    const total = String(hud.goal);
    if (layer.dataset.total !== total) layer.dataset.total = total;
  }
  const naming = !!hud?.naming;
  if (layer.hasAttribute("data-naming") !== naming)
    layer.toggleAttribute("data-naming", naming);
  // Without a picture the words stand on the glass by themselves.
  if (hud && (stops < 3 || busy)) return;
  const text = "TOTAL " + a.value + "枚";
  if (status.textContent !== text) status.textContent = text;
}

/** The lever first completes a volley that is still going up. True if it did. */
export function settleSky() {
  const view = seen?.view;
  if (!show?.parts || !show.ready || layer.hidden || leaving || !view)
    return false;
  const { world, closing } = show.parts;
  if (!playable() || !over(view)) return false;
  if (!world.busy && closing.open) return false;
  settle();
  world.flare([1, 1, 1], 0.42, 0.12);
  world.strike("crash");
  world.wave(640, 420, 1);
  return true;
}

/** Stops sounds and movement for a menu, a hidden tab or another game. */
export function clearSky() {
  if (!layer.hidden && seen?.view && !leaving) settle();
  else sound.hush();
}
/** The stage strikes its own drums, so the cabinet stays quiet. */
export const skyPlays = () =>
  !layer.hidden && !leaving && !!show?.ready && playable();

document.addEventListener("visibilitychange", () => {
  if (document.hidden) clearSky();
});
panel.addEventListener("toggle", () => {
  if (panel.open) clearSky();
});
