// Movement follows the visible transition, never the spin or its outcome.
export function wipeFor(kind?: string) {
  switch (kind) {
    case "place":
      return "page";
    case "next":
      return "strings";
    case "training-room":
      return "window";
    case "night-park":
      return "lantern";
    default:
      return undefined;
  }
}

export function dressCut(cut: HTMLElement) {
  const wipe = wipeFor(cut.dataset.cut);
  if (!wipe) return;

  cut.dataset.wipe = wipe;
  const layer = document.createElement("div");
  layer.className = "stage-wipe";
  cut.append(layer);
}
