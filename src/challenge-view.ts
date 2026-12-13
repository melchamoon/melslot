import { $ } from "./dom.ts";
import { asset } from "./files.ts";
import {
  type ChallengeFrame,
  type Track,
  readyCut,
  tracks,
} from "./challenge-scenes.ts";
import "./styles/challenge-camera.css";
import "./styles/challenge-accents.css";

const deck = $("backdrop");
const calmMotion = matchMedia("(prefers-reduced-motion: reduce)");
const ready = new Set<Track>();
const stage = document.createElement("div");
stage.className = "challenge-stage";
const edge = document.createElement("i");
edge.className = "challenge-edge";
const sparks = document.createElement("div");
sparks.className = "challenge-sparks";
let frame: ChallengeFrame | undefined;
let quiet = false;

function render() {
  const calm = quiet || calmMotion.matches;
  const shot = frame && readyCut(frame, ready, calm);
  if (!frame || !shot) {
    if (!frame || !stage.isConnected) {
      stage.remove();
      delete stage.dataset.track;
    } else {
      // Fade the actual last angle in place. Changing the split here would
      // momentarily reveal the duet before returning to the waiting pair.
      stage.setAttribute("data-curtain", "");
      stage.dataset.beat = "11";
    }
    return;
  }
  stage.removeAttribute("data-curtain");
  stage.dataset.track = frame.track;
  stage.dataset.cut = shot;
  stage.dataset.beat = String(frame.index);
  stage.dataset.accent = calm ? "rest" : frame.accent;
  stage.toggleAttribute("data-bright", frame.bright);
  stage.style.setProperty("--lens", String(calm ? 1 : frame.zoom));
  if (!stage.isConnected) deck.append(stage);
}

// Preload the same set for every course. Never use spin.cue to pick a file.
// A failure leaves the existing backstage still and all the HUD intact.
function prepare() {
  if (stage.childElementCount) return;
  for (const track of tracks) {
    const panel = document.createElement("div");
    panel.className = "challenge-panel";
    panel.dataset.part = track;
    const picture = new Image();
    picture.alt = "";
    picture.decoding = "async";
    picture.fetchPriority = "low";
    picture.onload = () => {
      ready.add(track);
      panel.append(picture);
      if (frame) render();
    };
    picture.src = asset("assets/challenge-" + track + ".jpg");
    stage.append(panel);
  }
  stage.append(edge, sparks);
}
calmMotion.addEventListener("change", render);

export function stageChallenge(
  next: ChallengeFrame | undefined,
  calm: boolean,
  practicing: boolean,
) {
  if (practicing || next) prepare();
  if (!frame && !next) return;
  const changed = next?.index !== frame?.index || next?.track !== frame?.track;
  if (frame?.track !== next?.track) stage.remove();
  frame = next;
  quiet = calm;
  render();
  if (!changed) return;
  // Replacing one short-lived flourish interrupts rather than queues hits.
  // Repaints, a manual bet or an open settings panel never trigger one.
  sparks.replaceChildren();
  if (
    !next ||
    !stage.isConnected ||
    calm ||
    calmMotion.matches ||
    next.accent === "rest" ||
    next.accent === "breath"
  )
    return;
  const stroke = document.createElement("i");
  stroke.className = "challenge-" + next.accent;
  sparks.append(stroke);
}
