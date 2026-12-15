import type { JudgeKind } from "./engine/types.ts";
import { asset } from "./files.ts";
import type { JudgeFrame } from "./judge-frame.ts";

const names = { bonus: "single", double: "double", blue: "blue" } as const;
const pictures = new Map<JudgeKind, HTMLImageElement>();
let selected: HTMLImageElement | undefined;
let outgoing: HTMLImageElement | undefined;

function prepare(kind: JudgeKind) {
  if (pictures.has(kind)) return;
  const image = new Image();
  image.alt = "";
  image.className = "judge-art";
  image.src = asset("assets/judge-" + names[kind] + ".jpg");
  pictures.set(kind, image);
  // Decode off the page. If unavailable, the existing stage stays in place.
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
  frame?: JudgeFrame,
  fadeToSky = false,
) {
  if (frame?.step !== "amount" || frame.stops !== 0) clearJudgeArtFade();
  if (!frame || frame.step === "amount" || frame.step === "result") {
    pictures.clear();
  } else if (frame.step === "seven" && frame.kind) {
    prepare(frame.kind);
  } else {
    // Identical requests before every draw, with no result in the DOM.
    for (const kind of ["bonus", "double", "blue"] as const) prepare(kind);
  }

  const next =
    frame?.step === "seven" && frame.kind
      ? pictures.get(frame.kind)
      : undefined;
  if (selected === next) return;
  if (fadeToSky && selected?.parentElement === view) {
    outgoing = selected;
    outgoing.className = "sky-outgoing-art";
    outgoing.onanimationend = outgoing.onanimationcancel = clearJudgeArtFade;
  } else selected?.remove();
  selected = next;
  if (!next) return;
  const present = () => {
    if (next === selected && next.naturalWidth) view.prepend(next);
  };
  if (next.complete) present();
  else next.onload = present;
}
