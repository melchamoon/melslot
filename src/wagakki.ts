import type { GameState } from "./engine/types.ts";
import { $, element } from "./dom.ts";
import "./styles/wagakki.css";

const stage = $("backdrop");
const cabinet = element("main");
let game: GameState | undefined;
let beat = -1;

// Two short, independent accents. A quick pair of stops can overlap, but
// at most one pulse per instrument is alive, even on a very fast machine.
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

// Only an actual lever/stop can add a stroke. Returning from a menu or
// restoring a save must not repeat a note or expose a pending judgement.
export function showWagakki(s: GameState, covered: boolean) {
  const sameGame = game === s;
  game = s;
  const active = s.mode === "extra";
  const step = s.spin?.stopped.length ?? -1;
  const next = active ? 4 * s.games + step : -1;
  const played = sameGame && next !== beat;
  const wasActive = beat >= 0;
  beat = next;
  if (
    !active ||
    covered ||
    s.verdict ||
    s.scene ||
    (!s.spin && !wasActive) ||
    s.moviesMode !== "all" ||
    cabinet.hasAttribute("data-calm") ||
    !$("lock").hidden
  ) {
    if (wasActive)
      for (const hit of stage.querySelectorAll("[data-wagakki]")) hit.remove();
    return;
  }
  if (!played) return;
  // The part alternates every stroke. In the final two bars they play
  // the downbeat together, regardless of this game's internal draw.
  if (step === 0 && s.left <= 2) {
    strike("taiko");
    strike("shamisen");
  } else strike(step % 2 === 0 ? "taiko" : "shamisen");
}
