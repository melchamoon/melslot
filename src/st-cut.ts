import type { GameState } from "./engine/types.ts";
import { $ } from "./dom.ts";
import { asset } from "./files.ts";
import { closeUpTime, storyShot, type CloseUp } from "./st-shot.ts";
import { storyLine, type StoryFrame } from "./st-story.ts";
import "./styles/st-cut.css";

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
let shot: HTMLElement | undefined;
function clear() {
  shot?.remove();
  shot = undefined;
}
reduce.addEventListener("change", clear);
document.addEventListener("visibilitychange", clear);

export function directStory(
  layer: HTMLElement,
  s: GameState,
  frame: StoryFrame | undefined,
  aligning: boolean,
) {
  const local = s === previous;
  previous = s;
  if (!frame && !s.hold?.story && !cue) return;
  const stops = s.spin?.stopped.length ?? 3;
  const moment =
    frame && !aligning ? [frame.story, frame.step, stops].join("/") : "";
  const advanced = moment !== cue;
  cue = moment;
  if (
    reduce.matches ||
    document.hidden ||
    $("panel").open ||
    layer.closest("[data-calm]")
  ) {
    clear();
    return;
  }
  if (s.hold?.story) prime();
  if (!local || !frame || aligning) {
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
}
