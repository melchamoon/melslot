// Puts the stage of SKY BONUS or DUAL DRIVE on the glass. Every call compares
// the saved game with what is already shown and plays only the difference, so a
// reload, a menu or a second paint can never repeat a show or give a result
// away.
import { beat } from "../audio.ts";
import { $, element } from "../dom.ts";
import type { GameState } from "../engine/types.ts";
import { warmArt } from "./art.ts";
import { climbZone } from "./climb.ts";
import { createClosing } from "./closing.ts";
import { type Glass, openGlass, sync } from "./glass.ts";
import { createHud } from "./hud.ts";
import { mineZone } from "./mine.ts";
import type { Act, View, Zone } from "./scene.ts";
import * as sound from "./sound.ts";
import type { World } from "./world.ts";
import "../styles/sky-stage.css";

const zones: readonly Zone[] = [mineZone, climbZone];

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

const fadeMs = 320;

type Seen = {
  game: GameState;
  zone: Zone;
  /** Missing until the zone itself has started. */
  act?: Act;
  order: readonly number[];
};
type Parts = ReturnType<typeof assemble>;
type Show = {
  zone: Zone;
  glass?: Glass;
  parts?: Parts;
  ready: boolean;
  /** What the player did before the pictures had arrived. */
  late?: () => void;
};
let seen: Seen | undefined;
let show: Show | undefined;
let leaving: ReturnType<typeof setTimeout> | undefined;
let request = 0;

/** Nothing moves by itself during AUTO, behind a menu or in a hidden tab. */
const playable = () =>
  !document.hidden && !panel.open && !cabinet.hasAttribute("data-calm");

function open(zone: Zone) {
  layer.dataset.zone = zone.id;
  zone.prepare?.();
  const glass = openGlass(layer, {
    words: zone.words,
    beat: () => (seen ? beat(seen.game) : { phase: 0, ms: 400 }),
    lost() {
      if (show !== own) return;
      // Start again from the saved game.
      const covering = !layer.hidden && !leaving;
      hide();
      if (!covering || !seen?.act) return;
      appear(zone, false);
      settle();
    },
  });
  layer.toggleAttribute("data-plain", !glass);
  const own: Show = { zone, ready: false };
  if (!glass) return own;
  const { world, canvas } = glass;
  own.glass = glass;
  own.parts = assemble(world, zone);
  void Promise.all([world.ready, world.art.ask(zone.art)]).then(() => {
    if (world.painter.lost) return;
    own.ready = true;
    canvas.dataset.ready = "";
    void world.art.ask(zone.later);
    if (show !== own) return;
    const { late } = own;
    own.late = undefined;
    late?.();
  });
  return own;
}
function assemble(world: World, zone: Zone) {
  const hud = createHud(world);
  const { scene, card } = zone.assemble(world, hud);
  return { world, hud, scene, closing: createClosing(world, hud, card) };
}
function drop() {
  cancelAnimationFrame(request);
  request = 0;
  show?.glass?.close();
  show = undefined;
}
function hide() {
  clearTimeout(leaving);
  leaving = undefined;
  layer.hidden = true;
  layer.removeAttribute("data-leaving");
  layer.removeAttribute("data-motion");
  layer.removeAttribute("data-lever");
  delete cabinet.dataset.sky;
  delete cabinet.dataset.skyHeat;
  status.textContent = "";
  drop();
}

/** Loads the stage during the game that leads to it. */
function prepare(zone: Zone) {
  if (show?.zone === zone && layer.hidden) return;
  hide();
  void warmArt(zone.later);
  show = open(zone);
}

/** Reels in the order in which they were stopped. */
function orderOf({ spin }: GameState, act: Act, prior: Seen | undefined) {
  if (spin) return [...spin.stopped];
  // The third stop clears the spin. Its reel is the one still missing.
  const known = prior?.act?.turn === act.turn ? prior.order : [];
  return [...known, ...[0, 1, 2].filter((reel) => !known.includes(reel))];
}

/** Shows the present state as it is, without playing the way there. */
function settle() {
  layer.removeAttribute("data-lever");
  const view = seen?.act?.view;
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
  hud.set(view.total);
  scene.rest(view);
  if (view.over) closing.settle(view.total);
  report();
}

function pull(view: View, first: boolean) {
  if (!show?.parts) return report();
  if (!show.ready) {
    show.late = () => pull(view, first);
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
    hud.set(view.total);
    scene.rest(view);
  } else sound.hush(0.24);
  if (first) {
    hud.set(view.total);
    scene.rest(view);
  }
  scene.lever(view, first);
  // The lamps under the reels light one by one for a lever, not a reload.
  layer.toggleAttribute("data-lever", true);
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
  const known = seen?.game === s;
  const covered = s.bonusNotice || s.resultNotice || s.bonusResult;
  const next = covered ? undefined : zones.find((zone) => zone.coming(s));
  if (next) {
    prepare(next);
    seen = { game: s, zone: next, order: [] };
    return false;
  }
  const prior = known ? seen : undefined;
  let act: Act | undefined;
  const zone = covered
    ? undefined
    : zones.find((one) => {
        act = one.read(s, prior?.zone === one ? prior.act : undefined);
        return act;
      });
  if (!act || !zone) {
    leave(known);
    return false;
  }

  const last = prior?.zone === zone ? prior.act : undefined;
  const { run, turn, view } = act;
  const { stops } = view;
  if (last?.run === run && last.turn === turn && last.view.stops === stops)
    return true;
  const order = orderOf(s, act, prior);
  seen = { game: s, zone, act, order };
  appear(zone, !!prior && playable());
  if (!prior || !playable()) settle();
  else if (turn && last?.turn !== turn) {
    // A stop can only follow its own lever. Anything else is not play.
    if (stops) settle();
    else pull(view, !last?.turn);
  } else if (last && stops === last.view.stops + 1)
    stopReel(view, order[stops - 1]);
  else settle();
  return true;
}

function appear(zone: Zone, fresh: boolean) {
  if (leaving || show?.zone !== zone) {
    hide();
    show = open(zone);
  }
  if (show?.parts)
    show.parts.world.calm =
      lessMotion.matches || cabinet.hasAttribute("data-calm");
  cabinet.dataset.sky = zone.id;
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

function frame(now: number) {
  request = requestAnimationFrame(frame);
  if (!show?.glass || !show.parts || !show.ready || panel.open) return;
  const { glass, parts } = show;
  const { world, hud, scene, closing } = parts;
  const dt = sync(world, now);
  const view = seen?.act?.view;
  if (view?.over && !world.busy && !closing.open) closing.begin(view.total);
  scene.step(dt);
  closing.step(dt);
  // The title of DUAL DRIVE needs the whole glass until it flies off.
  hud.step(dt, !!document.getElementById("driveEntry"));
  glass.begin();
  if (!closing.covering) scene.draw();
  closing.draw();
  world.grains.draw(world.painter);
  if (!closing.covering) scene.drawCall?.();
  hud.drawPops();
  hud.drawTotal();
  closing.drawCall();
  glass.end();
  report();
}

/** What the glass says, in words and for the lamps around it. */
function report() {
  const view = seen?.act?.view;
  if (!view) return;
  const { stops } = view;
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
  const heat = String(stops < 3 ? view.heat : 0);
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
  const text = "TOTAL " + view.total + "枚";
  if (status.textContent !== text) status.textContent = text;
}

/** The lever first completes an ending that is still on. True if it did. */
export function settleSky() {
  const view = seen?.act?.view;
  if (!show?.parts || !show.ready || layer.hidden || leaving || !view)
    return false;
  const { world, closing } = show.parts;
  if (!playable() || !view.over) return false;
  if (!world.busy && closing.open) return false;
  settle();
  world.flare([1, 1, 1], 0.42, 0.12);
  world.strike(seen?.zone.id === "climb" ? "climbSkip" : "mineSkip");
  world.wave(640, 420, 1);
  return true;
}

/** Stops sounds and movement for a menu, a hidden tab or another game. */
export function clearSky() {
  if (!layer.hidden && seen?.act && !leaving) settle();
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
