import type { CueShot } from "./cue-shot.ts";
import { asset } from "./files.ts";
import "./styles/cue-shots.css";

interface ShotView {
  frame: HTMLElement;
  kind: CueShot["kind"];
  ready: boolean;
}

let current: ShotView | undefined;

let leaving: HTMLElement | undefined;
export function dropLeavingShot() {
  leaving?.remove();
  leaving = undefined;
}
// Dissolve a finished close-up into the live background. It gives up its id
// at once, so the next exchange never finds the old picture.
function leave(frame: HTMLElement) {
  dropLeavingShot();
  const photo = frame.firstElementChild;
  if (photo instanceof HTMLImageElement) {
    const { transform, transformOrigin } = getComputedStyle(photo);
    photo.style.transform = transform;
    photo.style.transformOrigin = transformOrigin;
  }
  frame.removeAttribute("id");
  frame.className = "cue-shot-leaving";
  frame.onanimationend = dropLeavingShot;
  leaving = frame;
}
function clear(fresh = false) {
  if (fresh && current?.frame.isConnected) leave(current.frame);
  else current?.frame.remove();
  current = undefined;
}

// Every stay in the training room can end on the raised sticks. Fetch them
// on arrival, whatever the draws, so the invitation never waits.
let warmed: HTMLImageElement | undefined;
export function warmCount() {
  if (warmed) return;
  warmed = new Image();
  warmed.decoding = "async";
  warmed.fetchPriority = "low";
  warmed.src = asset("assets/cue-count.jpg");
}

function present(screen: HTMLElement, view: ShotView) {
  const { frame } = view;
  if (
    current !== view ||
    frame.isConnected ||
    !view.ready ||
    frame.dataset.beat === "prepare" ||
    document.hidden
  )
    return;
  // Paint above the moving background but behind every existing caption.
  screen.prepend(frame);
}

function prepare(screen: HTMLElement, kind: CueShot["kind"]): ShotView {
  const frame = document.createElement("div");
  frame.id = "cueShot";
  frame.dataset.kind = kind;
  frame.setAttribute("aria-hidden", "true");
  const photo = new Image();
  photo.alt = "";
  photo.draggable = false;
  photo.decoding = "async";
  frame.append(photo);
  const view = { frame, kind, ready: false };
  photo.src = asset("assets/cue-" + kind + ".jpg");
  // A quick reply may supersede this request, even with the same filename.
  // Leave the original backdrop intact for missing or undecodable art.
  void photo.decode().then(
    () => {
      view.ready = true;
      present(screen, view);
    },
    () => {},
  );
  return view;
}

export function showCueShot(
  screen: HTMLElement,
  shot: CueShot | undefined,
  fresh: boolean,
) {
  if (!shot || document.hidden) {
    clear(fresh);
    return;
  }
  dropLeavingShot();
  const { kind, beat } = shot;
  if (
    current?.kind !== kind ||
    (beat === "prepare" && current.frame.isConnected)
  )
    clear();
  current ??= prepare(screen, kind);
  const { frame } = current;
  if (frame.dataset.beat === beat) return;
  frame.dataset.beat = beat;
  // A reply may arrive while the first image is still decoding. Keep the
  // entry decision made by the first stop, including a restored quiet one.
  if (!frame.isConnected && (kind !== "park" || beat !== "reply"))
    frame.toggleAttribute("data-arrive", fresh);
  if (beat === "reply") frame.toggleAttribute("data-answer", fresh);
  present(screen, current);
}
