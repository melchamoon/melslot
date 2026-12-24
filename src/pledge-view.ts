import { pledgeTurn, pledgeWaiting, shownOmen } from "./engine/pledge.ts";
import { showsMiddleCherry } from "./engine/reels.ts";
import type { GameState } from "./engine/types.ts";
import { element } from "./dom.ts";
import { rise } from "./pledge-light.ts";
import { mountRim } from "./st-rim.ts";
import { symbolSource } from "./symbols.ts";

const screen = element(".lcd");
const cabinet = element("main");

// The rainbow of the ST frame. It promises the bonus of a middle cherry for
// three games and leaves together with the reversal of the reels.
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

type Step = "" | "omen" | "missed" | "turn" | "vow";
let previous: GameState | undefined;
let painted = "";

// A load or a repaint shows the same frame without playing it again.
export function showPledge(s: GameState, auto: boolean) {
  // An omen has a view of its own, without the frame.
  const turn = shownOmen(s) ? 0 : pledgeTurn(s);
  const missed = pledgeWaiting(s) && !showsMiddleCherry(s);
  const step: Step =
    turn && s.scene?.pledge
      ? "vow"
      : turn
        ? "turn"
        : missed
          ? "missed"
          : s.spin?.pledge && !s.spin.omen && showsMiddleCherry(s)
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
