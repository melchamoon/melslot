import { asset } from "./files.ts";
import { $ } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { sessionRoom } from "./session-shot.ts";
import "./styles/session-air.css";

const deck = $("backdrop");
const players = document.createElement("div");
players.className = "session-players";
for (const instrument of ["drum", "string"]) {
  const shot = new Image();
  shot.alt = "";
  shot.src = asset("assets/cut-" + instrument + ".jpg");
  players.append(shot);
}
const air = document.createElement("div");
air.className = "session-air";
air.setAttribute("aria-hidden", "true");

export function showSessionStage(s: GameState) {
  const room = sessionRoom(s);
  const spin = s.spin;
  const result = !!spin?.verdict || !!s.resultNotice;
  const step = spin?.stopped.length ?? 3;
  if (room && !result && !s.bar) {
    if (!players.isConnected) deck.append(players);
    players.dataset.room = room;
    players.dataset.step = String(step);
    players.dataset.intensity = spin?.intensity ?? "";
  } else players.remove();
  if (room && !result) {
    if (!air.isConnected) deck.append(air);
    if (air.dataset.room !== room) air.dataset.room = room;
    air.toggleAttribute("data-finale", s.left <= 2);
  } else if (air.isConnected) air.remove();
}
