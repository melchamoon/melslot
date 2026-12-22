import { element } from "./dom.ts";
import { asset } from "./files.ts";
import type { OutingArt } from "./outing.ts";
import "./styles/outing.css";

const cabinet = element("main");
const files: Record<OutingArt, string> = {
  street: "daily-outing",
  window: "daily-outing-window",
  bench: "daily-outing-bench",
};
const layers = "outing-view";

interface Request {
  art: OutingArt;
  image: HTMLImageElement;
  ready: boolean;
  // The game and stop at which the change was asked for.
  moment: string;
}
interface Visit {
  shown: OutingArt;
  request?: Request;
  // Hold the other pictures, so a change rarely has to wait for one.
  warm: HTMLImageElement[];
}
let visit: Visit | undefined;
let now = { moment: "", lever: false };

function picture(art: OutingArt) {
  const image = new Image();
  image.alt = "";
  image.draggable = false;
  image.src = asset("assets/" + files[art] + ".jpg");
  return image;
}

// The LCD paints the arriving picture itself, under the ordinary cut from
// the last place. Only a missing file falls back to the original one.
function enter(art: OutingArt) {
  const here: Visit = { shown: art, warm: [] };
  visit = here;
  cabinet.dataset.outing = art;
  for (const other of ["street", "window", "bench"] as const) {
    const image = picture(other);
    if (other !== art) image.fetchPriority = "low";
    here.warm.push(image);
    if (other !== art || art === "street") continue;
    image.decode().catch(() => {
      if (visit !== here || here.shown !== art) return;
      here.shown = cabinet.dataset.outing = "street";
      // Remember the attempt. The next change of picture asks afresh.
      here.request ??= { art, image, ready: false, moment: "" };
    });
  }
}

function ask(here: Visit, art: OutingArt): Request {
  const image = picture(art);
  // A picture held since the arrival is complete at once, even in fast play.
  const ready = image.complete && image.naturalWidth > 0;
  const request: Request = { art, image, ready, moment: now.moment };
  if (ready) return request;
  void image.decode().then(
    () => {
      request.ready = true;
      if (visit === here) present(here);
    },
    // Keep the picture on screen. Do not retry on every repaint.
    () => {},
  );
  return request;
}

// A slow picture never cuts in on a stop, BET or idle reels. It waits for
// another quiet lever, or for a reload to show it directly.
function present(here: Visit) {
  const { request } = here;
  if (!request?.ready || (request.moment !== now.moment && !now.lever)) return;
  const { image, art } = request;
  here.request = undefined;
  here.shown = art;
  // The departing close-up supplies the dissolve on this lever.
  if (cabinet.querySelector(".lcd > .cue-shot-leaving[data-outing-shot]")) {
    for (const old of deck().querySelectorAll("." + layers)) old.remove();
    cabinet.dataset.outing = art;
    return;
  }
  image.className = layers;
  image.dataset.art = art;
  image.onanimationend = () => {
    if (visit !== here || !image.isConnected) return;
    // Clear only what this picture covers, never a later one above it.
    for (const old of [...deck().children]) {
      if (old === image) break;
      if (old.className === layers) old.remove();
    }
    cabinet.dataset.outing = art;
  };
  deck().append(image);
}
const deck = () => element("#backdrop");

function leave() {
  if (!visit) return;
  visit = undefined;
  delete cabinet.dataset.outing;
  for (const old of deck().querySelectorAll("." + layers)) old.remove();
}

// The state has already chosen. Painting it again changes nothing.
export function showOuting(
  art: OutingArt | undefined,
  moment: string,
  lever: boolean,
) {
  if (!art) return leave();
  now = { moment, lever };
  if (!visit) return enter(art);
  if (art === visit.shown) visit.request = undefined;
  else if (visit.request?.art !== art) visit.request = ask(visit, art);
  present(visit);
}
