import type { GameState } from "./engine/types.ts";
import { $, element } from "./dom.ts";
import "./styles/wagakki.css";
import { showSessionStage } from "./session-stage.ts";

const stage = $("backdrop");
const cabinet = element("main");
let game: GameState | undefined;
let downbeat: GameState["spin"] = null;

function strike(instrument: "taiko" | "shamisen") {
  stage.querySelector('[data-wagakki="' + instrument + '"]')?.remove();
  const hit = document.createElement("div");
  hit.dataset.wagakki = instrument;
  for (let i = 0; i < 3; i++) hit.append(document.createElement("i"));
  hit.onanimationend = (event) => {
    if (event.target === hit) hit.remove();
  };
  stage.append(hit);
}

// Only the lever marks the downbeat. The first stop clears even a short
// remaining pulse, and a redraw or restored spin must not play it again.
export function showWagakki(s: GameState, covered: boolean) {
  showSessionStage(s);
  const spin = s.mode === "extra" && !s.spin?.stopped.length ? s.spin : null;
  const fresh = game === s && spin !== downbeat;
  const previous = downbeat;
  game = s;
  downbeat = spin;
  if (
    !spin ||
    covered ||
    s.verdict ||
    s.scene ||
    s.moviesMode !== "all" ||
    cabinet.hasAttribute("data-calm") ||
    // The freeze lever must not show that the session is still going.
    !!spin.freeze
  ) {
    if (previous)
      for (const hit of stage.querySelectorAll("[data-wagakki]")) hit.remove();
    return;
  }
  if (!fresh) return;
  strike("taiko");
  if (s.left <= 2) strike("shamisen");
}
