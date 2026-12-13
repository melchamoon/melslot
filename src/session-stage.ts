import { playFinalCut } from "./audio.ts";
import { $, element } from "./dom.ts";
import type { GameState, SessionActor } from "./engine/types.ts";
import { sessionRoom, sessionShot, type SessionRoom } from "./session-shot.ts";
import { sessionLines } from "./session-lines.ts";
import "./styles/session-air.css";
import "./styles/session-lock.css";
import "./styles/session-camera.css";

const lock = $("lock");
const cabinet = element("main");
const deck = $("backdrop");
const air = document.createElement("div");
air.className = "session-air";
air.setAttribute("aria-hidden", "true");
let previous: GameState | undefined;
let spin: GameState["spin"] = null;
let lastStage = 0;
let camera: HTMLElement | undefined;

function frame(
  room: SessionRoom,
  actor: SessionActor,
  stage: number,
  fresh: boolean,
) {
  const { shot, lead } = sessionShot(room, actor, stage);
  lock.dataset.session = room;
  lock.dataset.lead = lead;
  lock.dataset.shot = shot;
  lock.toggleAttribute("data-take", fresh);
  camera = document.createElement("div");
  camera.setAttribute("aria-hidden", "true");
  camera.className = "session-camera";
  camera.dataset.step = String(stage);
  const panes = shot === "reply" ? ["left", "right"] : [lead];
  for (const side of panes) {
    const pane = document.createElement("div");
    pane.className = "session-pane";
    pane.dataset.side = side;
    camera.append(pane);
  }
  const trim = document.createElement("div");
  trim.className = "session-trim";
  camera.append(trim, sessionLines(room === "paper"));
  lock.prepend(camera);
  // Preserve the status text even when the numeral lands independently.
  const title = element("b", lock);
  if (stage < 3) {
    const digit = document.createElement("strong");
    digit.textContent = String(stage);
    title.replaceChildren("LOCK  ", digit);
  }
}

function clearFrame() {
  if (!camera) return;
  camera.remove();
  camera = undefined;
  delete lock.dataset.session;
  delete lock.dataset.shot;
  delete lock.dataset.lead;
  delete lock.dataset.take;
}

// Run after the common lock and the cabinet's motion preferences have been
// rendered. A stop replaces the shot synchronously; there is no callback
// that could cover the next stop, the question or a restored game.
export function showSessionStage(s: GameState, covered: boolean) {
  const room = sessionRoom(s);
  const fresh =
    previous === s && !covered && !cabinet.hasAttribute("data-calm");
  const same = spin === s.spin;
  previous = s;
  spin = s.spin;
  const stage = spin ? spin.stopped.length + 1 : 0;
  const advanced = !same || stage !== lastStage;
  lastStage = stage;
  if (room && s.moviesMode === "all" && !s.resultNotice && !spin?.verdict) {
    if (!air.isConnected) deck.append(air);
    if (air.dataset.room !== room) air.dataset.room = room;
    air.toggleAttribute("data-finale", s.left <= 2 || !!s.verdict);
  } else if (air.isConnected) air.remove();

  const actor = spin?.session?.actor;
  if (
    !room ||
    !actor ||
    !spin ||
    lock.hidden ||
    spin.verdict ||
    s.resultNotice
  ) {
    clearFrame();
    return;
  }
  if (same && camera && camera.dataset.step === String(stage)) {
    if (!fresh) delete lock.dataset.take;
    return;
  }
  clearFrame();
  frame(room, actor, stage, fresh);
  // Only the solo and split are colour-ranked. The third lock is always
  // red and already carries its own freeze or encore announcement.
  if (fresh && advanced && stage < 3 && lock.dataset.lockColor === "red")
    playFinalCut("red");
}
