import type { GameState } from "./engine/types.ts";
import { $ } from "./dom.ts";
import { asset } from "./files.ts";
import { playFinalCut } from "./audio.ts";
import { closeUpTime, storyShot, lastShot, type CloseUp } from "./st-shot.ts";
import { storyLine, type StoryFrame } from "./st-story.ts";
import "./styles/st-cut.css";
import "./styles/st-last-cut.css";

const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const stills = new Map<CloseUp, HTMLImageElement>();

// Use the same three requests for every story, even when the intended shot
// is different. A slow decode may help the next stop, never replay this one.
function prime() {
  for (const name of ["drum", "string", "duo"] as const) {
    if (stills.has(name)) continue;
    const image = new Image();
    stills.set(name, image);
    image.decoding = "async";
    image.src = asset("assets/cut-" + name + ".jpg");
    void image.decode().then(
      () => {
        image.dataset.ready = "";
      },
      () => {
        /* The light cue is complete without the portrait. */
      },
    );
  }
}

let previous: GameState | undefined;
let cue = "";
let redPlayed = false;
let shot: HTMLElement | undefined;
function clear() {
  shot?.remove();
  shot = undefined;
}
reduce.addEventListener("change", clear);
document.addEventListener("visibilitychange", clear);
$("panel").addEventListener("toggle", () => {
  if ($("panel").open) clear();
});

function last(layer: HTMLElement, s: GameState, auto: boolean) {
  const plan = lastShot(s, auto, reduce.matches);
  if (!plan) return;
  const cut = document.createElement("div");
  cut.className = "st-last-cut";
  cut.setAttribute("aria-hidden", "true");
  cut.dataset.cut = plan.cut;
  cut.dataset.face = plan.close;
  cut.toggleAttribute("data-static", plan.still);
  // Freeze the choice at contact. If an eye close-up has not decoded
  // yet, crop the visible face rather than replacing it halfway through.
  const desired = stills.get(plan.close)!;
  const live = layer.querySelector<HTMLImageElement>(":scope > img.ready");
  const fallback =
    !desired.naturalWidth && live?.naturalWidth ? live : undefined;
  cut.toggleAttribute("data-fallback", !!fallback);
  cut.style.setProperty(
    "--portrait",
    'url("' + (fallback ?? desired).src + '")',
  );
  cut.innerHTML =
    '<i class="last-streak"></i><i class="last-slice"></i><i class="last-spark"></i>';
  cut.onanimationend = (event) => {
    if (event.target === cut && shot === cut) clear();
  };
  shot = cut;
  layer.append(cut);
  playFinalCut(plan.cut);
}

export function directStory(
  layer: HTMLElement,
  s: GameState,
  frame: StoryFrame | undefined,
  aligning: boolean,
  auto: boolean,
) {
  const local = s === previous;
  previous = s;
  if (!frame && !s.hold?.story && !cue) return;
  const stops = s.spin?.stopped.length ?? 3;
  const moment =
    frame && !aligning ? [frame.story, frame.step, stops].join("/") : "";
  const advanced = moment !== cue;
  cue = moment;
  // The fourth exchange can cut across as many as three portraits. Tie a
  // single accent to the first one actually seen, not to the red rim.
  if (frame?.step !== 4 || !stops) redPlayed = false;
  else if (!local) {
    redPlayed = Array.from({ length: stops }, (_, n) => n + 1).some(
      (n) => !!storyShot(frame, n)?.close,
    );
  }
  if (document.hidden || $("panel").open || auto || s.moviesMode === "off") {
    clear();
    return;
  }
  if (s.hold?.story) prime();
  if (!local || !frame || aligning || frame.step === "suspense") {
    clear();
    return;
  }
  if (frame.step === "final") {
    if (!advanced) return;
    clear();
    last(layer, s, auto);
    return;
  }
  if (reduce.matches || layer.closest("[data-calm]")) {
    clear();
    return;
  }
  if (!advanced) return;
  clear();
  const plan = storyShot(frame, stops);
  if (!plan) return;
  const cut = document.createElement("div");
  cut.className = "st-moment";
  cut.setAttribute("aria-hidden", "true");
  cut.dataset.light = plan.light;
  cut.dataset.side = plan.side;
  const duration = closeUpTime(plan, storyLine(s)?.text);
  cut.style.setProperty("--shot-time", duration + "ms");
  cut.innerHTML = '<i class="st-ray"></i>';
  const photo = plan.close && stills.get(plan.close);
  if (photo && photo.dataset.ready !== undefined) {
    const strip = document.createElement("i");
    strip.className = "st-glance";
    strip.style.setProperty("--still", 'url("' + photo.src + '")');
    cut.dataset.face = plan.close;
    cut.append(strip);
  }
  // Replacing the complete overlay also cancels the previous sweep. Don't
  // queue stale responses or clear the next shot on a very quick stop.
  cut.onanimationend = (event) => {
    if (event.animationName === "st-moment" && shot === cut) clear();
  };
  shot = cut;
  layer.append(cut);
  if (!redPlayed && frame.step === 4 && cut.dataset.face) {
    redPlayed = true;
    playFinalCut("red");
  }
}
