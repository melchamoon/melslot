import { pledgeTurn, pledgeWaiting } from "./engine/pledge.ts";
import { showsMiddleCherry } from "./engine/reels.ts";
import type { GameState } from "./engine/types.ts";
import { element } from "./dom.ts";
import { mountRim } from "./st-rim.ts";
import { symbolSource } from "./symbols.ts";
import "./styles/pledge.css";

const screen = element(".lcd");
const cabinet = element("main");

// The rainbow of the ST frame. It promises the bonus for three games and
// leaves together with the reversal of the reels.
const rim = document.createElement("div");
rim.id = "pledge";
rim.className = "st-rim-panel";
rim.dataset.stLevel = "5";
rim.setAttribute("aria-hidden", "true");
const reflect = mountRim(rim);

// A missed cherry is shown here instead, without a word about it.
const omen = document.createElement("div");
omen.id = "pledgeOmen";
omen.hidden = true;
omen.setAttribute("aria-hidden", "true");
const cherry = new Image();
cherry.src = symbolSource(2);
cherry.alt = "";
omen.append(cherry);
screen.append(omen, rim);

// Soft beads rise from the left reel for the cherry, and from the whole
// width under the vow. Fixed fractions keep the faces clear every time.
function rise(kind: "omen" | "vow") {
  const light = document.createElement("div");
  light.className = "pledge-light";
  light.dataset.kind = kind;
  light.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 34; i++) {
    const t = (i * 0.61803) % 1;
    const bead = document.createElement("i");
    bead.style.width = 1.5 + 3.4 * ((i * 0.37) % 1) + "cqw";
    bead.style.left = (kind === "omen" ? 8 + 18 * t : 3 + 94 * t) + "%";
    bead.style.setProperty(
      "--drift",
      (kind === "omen" ? 2 + 46 * ((i * 0.29) % 1) : 8 * (t - 0.5)) + "cqw",
    );
    bead.style.setProperty("--rise", -(14 + ((i * 7) % 5) * 7) + "cqw");
    bead.style.animationDelay = ((i * 43) % 330) + "ms";
    bead.style.animationDuration = 760 + 540 * t + "ms";
    light.append(bead);
  }
  // The glow behind the beads outlasts the last of them.
  light.onanimationend = ({ target }) => {
    if (target === light) light.remove();
  };
  screen.querySelector(".pledge-light")?.remove();
  screen.append(light);
}

type Step = "" | "omen" | "missed" | "turn" | "vow";
let previous: GameState | undefined;
let painted = "";

// A load or a repaint shows the same frame without playing it again.
export function showPledge(s: GameState, auto: boolean) {
  const turn = pledgeTurn(s);
  const missed = pledgeWaiting(s) && !showsMiddleCherry(s);
  const step: Step = s.scene?.pledge
    ? "vow"
    : turn
      ? "turn"
      : missed
        ? "missed"
        : s.spin?.pledge && showsMiddleCherry(s)
          ? "omen"
          : "";
  const key = step + turn;
  const live = previous === s && painted !== key && !auto && !document.hidden;
  previous = s;
  painted = key;
  if (turn) cabinet.dataset.pledge = step;
  else delete cabinet.dataset.pledge;
  omen.hidden = !missed;
  omen.toggleAttribute("data-enter", missed && live);
  if (!live) return;
  if (turn) reflect();
  if (step === "omen" || step === "vow") rise(step);
}
