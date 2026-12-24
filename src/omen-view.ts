import { pledgeTurn, shownOmen } from "./engine/pledge.ts";
import type { GameState } from "./engine/types.ts";
import { element } from "./dom.ts";
import { strikeBeat } from "./omen-beat.ts";
import { omenLinks } from "./omen-lines.ts";
import { behindWords, rise } from "./pledge-light.ts";
import "./styles/omen.css";

const screen = element(".lcd");
const cabinet = element("main");

// The words of the chain, just above the bubble.
const chain = document.createElement("div");
chain.id = "omenChain";
chain.hidden = true;
chain.setAttribute("aria-hidden", "true");
screen.append(chain);

// One soft ring for each press, wide enough to leave the screen.
function ripple() {
  const ring = document.createElement("i");
  ring.className = "omen-ripple";
  ring.setAttribute("aria-hidden", "true");
  ring.onanimationend = () => ring.remove();
  behindWords(ring);
}

function showChain(words: readonly string[], live: boolean) {
  chain.hidden = !words.length;
  while (chain.childElementCount > words.length) chain.lastChild?.remove();
  words.forEach((word, i) => {
    let link = chain.children[i];
    if (link?.textContent === word) return;
    link?.remove();
    link = document.createElement("b");
    // Only the sound that the next word has to begin with is coloured.
    const end = document.createElement("i");
    end.textContent = word.slice(-1);
    link.append(word.slice(0, -1), end);
    link.toggleAttribute("data-enter", live);
    chain.insertBefore(link, chain.children[i] ?? null);
  });
}

let previous: GameState | undefined;
let painted = "";

// A load or a repaint shows the same frame without playing it again.
export function showOmen(s: GameState, auto: boolean) {
  const omen = shownOmen(s);
  const turn = pledgeTurn(s);
  const vow = !!s.scene?.pledge;
  const stops = vow ? 3 : (s.spin?.stopped.length ?? 3);
  const key = omen ? omen + turn + stops + vow : "";
  const live =
    !!omen && previous === s && painted !== key && !auto && !document.hidden;
  previous = s;
  painted = key;
  if (omen) cabinet.dataset.omen = vow ? "vow" : "turn";
  else delete cabinet.dataset.omen;
  showChain(omen ? omenLinks(s) : [], live);
  if (!live) return;
  if (omen === "beat") ripple();
  // The vow is spoken over the cheer alone.
  if (omen === "beat" && !vow) strikeBeat(turn, stops);
  if (vow) rise("vow");
  else if (!stops && turn > (omen === "beat" ? 1 : omen === "sync" ? 2 : 3))
    rise("line");
}
