import { $ } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { sessionRoom } from "./session-shot.ts";
import "./styles/session-air.css";

const deck = $("backdrop");
const air = document.createElement("div");
air.className = "session-air";
air.setAttribute("aria-hidden", "true");

export function showSessionStage(s: GameState) {
  const room = sessionRoom(s);
  const spin = s.spin;
  const result = !!spin?.verdict || !!s.resultNotice;
  if (room && !result) {
    if (!air.isConnected) deck.append(air);
    if (air.dataset.room !== room) air.dataset.room = room;
    air.toggleAttribute("data-finale", s.left <= 2);
  } else if (air.isConnected) air.remove();
}
