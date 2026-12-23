import type { JudgeKind } from "./engine/types.ts";
import { asset } from "./files.ts";
import { embers } from "./judge-embers.ts";
import type { JudgeFrame } from "./judge-frame.ts";

// The picture of each win and the title pieces over it, back to front.
// See docs/molten.md for how the pieces are made.
const wins = {
  bonus: ["single", "red-7", "red-big", "red-bonus"],
  double: ["double", "gold-w", "red-7", "red-7", "gold-bonus"],
  blue: ["blue", "blue-7", "blue-sky", "blue-bonus"],
} as const;
const scenes = new Map<JudgeKind, HTMLElement>();
let selected: HTMLElement | undefined;
let outgoing: HTMLElement | undefined;

function picture(file: string) {
  const image = new Image();
  image.alt = "";
  image.src = asset("assets/" + file);
  return image;
}

function prepare(kind: JudgeKind) {
  if (scenes.has(kind)) return;
  const scene = document.createElement("div");
  scene.className = "judge-win";
  scene.dataset.win = kind;
  // The status of the view already names the win.
  scene.setAttribute("aria-hidden", "true");
  const [shot, ...pieces] = wins[kind];
  const art = picture("judge-" + shot + ".jpg");
  art.className = "judge-art";
  scene.append(art);
  for (const name of pieces) {
    const piece = document.createElement("span");
    piece.className = "judge-piece";
    piece.dataset.piece = name;
    const path = asset("assets/molten-" + name + "-rim.webp");
    const rim = new URL(path, document.baseURI);
    piece.style.setProperty("--glint-mask", 'url("' + rim.href + '")');
    piece.append(picture("molten-" + name + ".webp"));
    scene.append(piece);
  }
  scenes.set(kind, scene);
  // Decode off the page.
  for (const image of scene.querySelectorAll("img"))
    void image.decode().catch(() => {});
}

export function clearJudgeArtFade() {
  if (!outgoing) return;
  outgoing.onanimationend = outgoing.onanimationcancel = null;
  outgoing.remove();
  outgoing = undefined;
}

export function showJudgeArt(
  view: HTMLElement,
  frame: JudgeFrame | undefined,
  fresh: boolean,
  fadeToSky: boolean,
) {
  if (frame?.step !== "amount" || frame.stops !== 0) clearJudgeArtFade();
  if (!frame || frame.step === "amount" || frame.step === "result") {
    scenes.clear();
  } else if (frame.step === "seven" && frame.kind) {
    prepare(frame.kind);
  } else {
    // Identical requests before every draw, with no result in the DOM.
    for (const kind of ["bonus", "double", "blue"] as const) prepare(kind);
  }

  const kind = frame?.step === "seven" ? frame.kind : undefined;
  const next = kind && scenes.get(kind);
  if (selected === next) return;
  if (fadeToSky && selected?.parentElement === view) {
    outgoing = selected;
    outgoing.setAttribute("data-leaving", "");
    outgoing.onanimationend = outgoing.onanimationcancel = (event) => {
      if (event.target === outgoing) clearJudgeArtFade();
    };
  } else selected?.remove();
  selected = next;
  if (!kind || !next) return;
  const images = [...next.querySelectorAll("img")];
  const present = () => {
    // Without the picture, the existing stage stays in place.
    if (next !== selected || !images[0].naturalWidth) return;
    // Without the whole title, the text of the status does.
    if (images.some((image) => !image.naturalWidth))
      for (const image of images.slice(1)) image.parentElement?.remove();
    next.append(embers(kind, fresh));
    view.prepend(next);
  };
  if (images.every((image) => image.complete)) present();
  else
    void Promise.allSettled(images.map((image) => image.decode())).then(
      present,
    );
}
