import type { CueShot } from "./cue-shot.ts";
import { playFinalCut } from "./audio.ts";
import { $ } from "./dom.ts";
import { asset } from "./files.ts";
import "./styles/cue-shots.css";

interface ShotView {
  frame: HTMLElement;
  kind: CueShot["kind"];
  ready: boolean;
}

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let current: ShotView | undefined;

function clear() {
  current?.frame.remove();
  current = undefined;
}
reduced.addEventListener("change", () => {
  if (reduced.matches) clear();
});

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
  // Only the special duet replaces the park backdrop. The second reply
  // reuses this same frame, and a restored picture has no entry beat.
  if (
    view.kind === "park" &&
    frame.hasAttribute("data-arrive") &&
    !$("panel").open
  )
    playFinalCut("red");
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
  if (!shot || reduced.matches || document.hidden) {
    clear();
    return;
  }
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
