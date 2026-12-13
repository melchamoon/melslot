import type { GameState } from "./engine/types.ts";
import { $ } from "./dom.ts";
import { asset } from "./files.ts";
import medal from "./st-victory.svg?raw";
import "./styles/st-victory.css";

const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const art = new Image();
const plate = medal.trim().replace(/>\s+</g, "><");
let previous: GameState | undefined;
let active: HTMLElement | undefined;
let restoring: HTMLElement | undefined;
let ready = false;

function settle() {
  active?.removeAttribute("data-strike");
}
reduce.addEventListener("change", settle);
document.addEventListener("visibilitychange", settle);
$("panel").addEventListener("toggle", settle);

// Ask at ST entry, never in response to a hidden draw. When a stop wins the
// race, keep the ST duet for this take. A cold restore has no impact beat.
function prime() {
  art.alt = "";
  art.decoding = "async";
  art.src = asset("assets/st-victory.jpg");
  void art.decode().then(
    () => {
      ready = true;
      restoring?.replaceChildren(art);
      restoring = undefined;
    },
    () => {
      restoring = undefined;
    },
  );
}

export function showVictory(
  card: HTMLElement,
  s: GameState,
  visible: boolean,
  aligning: boolean,
) {
  const fresh = previous === s;
  previous = s;
  if (s.mode === "rush" && !art.src) prime();
  if (!visible) {
    if (active) {
      settle();
      card.replaceChildren();
      active = restoring = undefined;
    }
    return;
  }
  const animate =
    fresh &&
    !aligning &&
    !reduce.matches &&
    !document.hidden &&
    !$("panel").open &&
    !card.closest("[data-calm]");
  if (active) {
    if (!animate) settle();
    if (aligning) restoring = undefined;
    return;
  }
  active = card;
  const stage = document.createElement("div");
  stage.className = "st-v-stage";
  stage.setAttribute("aria-hidden", "true");
  if (ready) stage.append(art);
  else {
    stage.style.backgroundImage = 'url("' + asset("assets/st-duet.jpg") + '")';
    if (!fresh) restoring = stage;
  }
  card.innerHTML =
    plate + '<span class="st-v-caption"><span>V</span>確定</span>';
  card.prepend(stage);
  card.toggleAttribute("data-strike", animate);
}
