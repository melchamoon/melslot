import type { GameState } from "./engine/types.ts";
import { $ } from "./dom.ts";
import { asset } from "./files.ts";
import { playFinalCut } from "./audio.ts";
import { storyShot, lastShot, type CloseUp } from "./st-shot.ts";
import type { StoryFrame } from "./st-story.ts";
import "./styles/st-cut.css";
import "./styles/st-last-cut.css";

const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const stills = new Map<CloseUp, HTMLImageElement>();

// Decode the three closing portraits while the story is still running.
// A slow decode falls back to the visible illustration on the closing cut.
function prime() {
  for (const name of ["drum", "string", "duo"] as const) {
    if (stills.has(name)) continue;
    const image = new Image();
    stills.set(name, image);
    image.decoding = "async";
    image.src = asset("assets/cut-" + name + ".jpg");
    void image.decode().catch(() => {
      /* The closing cut falls back to the visible illustration. */
    });
  }
}

let previous: GameState | undefined;
let cue = "";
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
  cut.style.setProperty("--shot-time", plan.duration + "ms");
  cut.innerHTML = '<i class="st-ray"></i>';
  // Replacing the complete overlay also cancels the previous sweep. Don't
  // queue stale responses or clear the next shot on a very quick stop.
  cut.onanimationend = (event) => {
    if (event.animationName === "st-moment" && shot === cut) clear();
  };
  shot = cut;
  layer.append(cut);
}
