import { element } from "./dom.ts";
import { asset } from "./files.ts";
import { cameraPath } from "./daily-camera.ts";
import type { DailyPlace } from "./daily-stage.ts";
import { showAtmosphere } from "./normal-atmosphere.ts";
import { pictures, type OutingArt } from "./outing.ts";
import "./styles/outing.css";

const cabinet = element("main");
const lcd = element(".lcd");
const angles = Object.fromEntries(
  Object.values(pictures)
    .flat()
    .map(([id, , file, daylight]) => [id, { file, daylight }]),
);
const layers = "outing-view";

interface Request {
  art: OutingArt;
  image: HTMLImageElement;
  ready: boolean;
  delayed?: boolean;
  // The game and stop at which the change was asked for.
  moment: string;
}
interface Visit {
  place: DailyPlace;
  alt: boolean;
  shown: OutingArt;
  request?: Request;
  // Hold the other pictures, so a change rarely has to wait for one.
  warm: HTMLImageElement[];
}
let visit: Visit | undefined;
let now = { moment: "", lever: false };

function aim(art: OutingArt) {
  for (const [name, value] of Object.entries(cameraPath(art)))
    lcd.style.setProperty(name, value + "%");
}
function paint(here: Visit, art: OutingArt) {
  aim(art);
  cabinet.dataset.outing = cabinet.dataset.outingNext = art;
  const url = (name: string) =>
    'url("' +
    new URL(asset("assets/" + name + ".jpg"), document.baseURI).href +
    '")';
  const { file, daylight } = angles[art];
  deck().style.setProperty("--daylight", daylight ?? "");
  const original = pictures[here.place][0][0] === art;
  lcd.style.setProperty(
    "--daily-image",
    original && here.alt ? url(file + "-2") + "," + url(file) : url(file),
  );
  deck().toggleAttribute("data-original", original);
  showAtmosphere(
    deck(),
    original && !cabinet.hasAttribute("data-calm") ? here.place : undefined,
  );
}
function picture(here: Visit, art: OutingArt) {
  const image = new Image();
  image.alt = "";
  image.draggable = false;
  image.dataset.art = art;
  image.src = asset(
    "assets/" +
      angles[art].file +
      (here.alt && pictures[here.place][0][0] === art ? "-2" : "") +
      ".jpg",
  );
  return image;
}

// The LCD paints the arriving picture itself, under the ordinary cut from
// the last place. Only a missing file falls back to the original one.
function enter(place: DailyPlace, alt: boolean, art: OutingArt) {
  const original = pictures[place][0][0];
  const here: Visit = { place, alt, shown: art, warm: [] };
  visit = here;
  paint(here, art);
  for (const [other] of pictures[place]) {
    const image = picture(here, other);
    if (other !== art) image.fetchPriority = "low";
    here.warm.push(image);
    if (other !== art || art === original) continue;
    image.decode().catch(() => {
      if (visit !== here || here.shown !== art || here.request) return;
      here.shown = original;
      paint(here, original);
      // Remember the attempt. The next change of picture asks afresh.
      here.request = { art, image, ready: false, moment: "" };
    });
  }
}

function ask(here: Visit, art: OutingArt): Request {
  // A picture held since the arrival is complete at once, even in fast play.
  // Show that very element: WebKit checks a file it kept from an earlier visit
  // with the server for every new one. Only a picture that is still under a
  // fade, or that failed to load, is fetched again.
  const held = here.warm.find(
    (image) =>
      image.dataset.art === art &&
      !image.isConnected &&
      (!image.complete || image.naturalWidth > 0),
  );
  const image = held ?? picture(here, art);
  const ready = image.complete && image.naturalWidth > 0;
  const request: Request = { art, image, ready, moment: now.moment };
  if (ready) return request;
  void image.decode().then(
    () => {
      request.ready = true;
      // A late picture waits for another quiet lever. A debug move can
      // also request a picture at rest, without a game to finish.
      if (visit !== here || here.request !== request) return;
      if (request.moment.endsWith("/idle") && now.moment === request.moment)
        present(here);
      else request.delayed = true;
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
  if (!request?.ready) return;
  if (request.delayed && (!now.lever || request.moment === now.moment)) return;
  const { image, art } = request;
  here.request = undefined;
  here.shown = art;
  // The departing close-up supplies the dissolve on this lever.
  if (cabinet.querySelector(".lcd > .cue-shot-leaving[data-outing-shot]")) {
    for (const old of deck().querySelectorAll("." + layers)) old.remove();
    paint(here, art);
    return;
  }
  // The bubble makes room at once. The rest follows when the fade is over.
  cabinet.dataset.outingNext = art;
  image.className = layers;
  delete image.dataset.settled;
  image.onanimationend = () => {
    if (visit !== here || !image.isConnected) return;
    // Clear only what this picture covers, never a later one above it.
    for (const old of [...deck().children]) {
      if (old === image) break;
      if (old.className === layers) old.remove();
    }
    paint(here, art);
    image.dataset.settled = "";
  };
  deck().append(image);
  // The camera eases into the next path under the dissolve.
  aim(art);
}
const deck = () => element("#backdrop");

function leave() {
  if (!visit) return;
  delete cabinet.dataset.outing;
  delete cabinet.dataset.outingNext;
  lcd.style.removeProperty("--daily-image");
  for (const name of Object.keys(cameraPath(visit.shown)))
    lcd.style.removeProperty(name);
  deck().removeAttribute("data-original");
  deck().style.removeProperty("--daylight");
  for (const old of deck().querySelectorAll("." + layers)) old.remove();
  visit = undefined;
}

// The state has already chosen. Painting it again changes nothing.
export function showOuting(
  place: DailyPlace | undefined,
  alt: boolean,
  selected: OutingArt | undefined,
  moment: string,
  lever: boolean,
) {
  if (!place) return leave();
  const art = selected ?? pictures[place][0][0];
  now = { moment, lever };
  if (!visit || visit.place !== place || visit.alt !== alt) {
    leave();
    return enter(place, alt, art);
  }
  if (art === visit.shown) visit.request = undefined;
  else if (visit.request?.art !== art) visit.request = ask(visit, art);
  present(visit);
}
