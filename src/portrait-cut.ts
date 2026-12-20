import { asset } from "./files.ts";
import "./styles/st-last-cut.css";
type CloseUp = "drum" | "string" | "duo";

const stills = new Map<CloseUp, HTMLImageElement>();

// Decode the three closing portraits before the first stop.
// A slow decode falls back to the visible illustration on the closing cut.
export function primePortraits() {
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

export function portraitCut(
  layer: HTMLElement,
  color: "white" | "normal" | "red" | "rainbow",
  face: CloseUp,
) {
  primePortraits();
  const cut = document.createElement("div");
  cut.className = "st-last-cut";
  cut.setAttribute("aria-hidden", "true");
  cut.dataset.cut = color;
  cut.dataset.face = face;
  // Freeze the choice at contact. If an eye close-up has not decoded
  // yet, crop the visible face rather than replacing it halfway through.
  const desired = stills.get(face)!;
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
  return cut;
}
