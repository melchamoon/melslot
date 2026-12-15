import { playingResult } from "./verdict-still.ts";
import { $ } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { sessionRoom } from "./session-shot.ts";
import "./styles/session-air.css";

const deck = $("backdrop");
const air = document.createElement("div");
air.className = "session-air";
air.setAttribute("aria-hidden", "true");

// The air behind every session warms up for its last games and for a
// result held until the next lever.
export function showSessionStage(s: GameState) {
  const room = sessionRoom(s);
  const spin = s.spin;
  // The freeze still belongs to the session. The air leaves with the result.
  const frozen = !!document.querySelector('.frame[data-reveal="freeze"]');
  const result = !frozen && !!playingResult(s);
  if (room && !result) {
    if (!air.isConnected) deck.append(air);
    if (air.dataset.room !== room) air.dataset.room = room;
    air.toggleAttribute(
      "data-finale",
      s.left <= 2 || !!s.verdict || frozen || (!spin && !!s.czFreeze),
    );
  } else if (air.isConnected) air.remove();
}
