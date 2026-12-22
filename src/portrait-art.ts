import {
  type Expression,
  type Player,
  fallbackFace,
  sheetFace,
  sheetRatio,
} from "./expression.ts";
import { asset } from "./files.ts";

function sheet(who: Player) {
  const image = new Image();
  image.decoding = "async";
  image.fetchPriority = "low";
  image.src = asset("assets/" + sheetFace(who, "talk").art + ".jpg");
  const state: { ready: boolean; loaded: Promise<boolean> } = {
    ready: false,
    loaded: image.decode().then(
      () => {
        state.ready =
          Math.abs(image.naturalWidth / image.naturalHeight - sheetRatio) <
          0.03;
        return state.ready;
      },
      () => false,
    ),
  };
  return state;
}

const cast = { M: sheet("M"), N: sheet("N") };
function place(image: HTMLImageElement, crop: ReturnType<typeof sheetFace>) {
  image.style.width = crop.width + "%";
  image.style.top = crop.top + "%";
  image.style.left = crop.left + "%";
  const source = asset("assets/" + crop.art + ".jpg");
  if (image.getAttribute("src") !== source) image.src = source;
}

export function faceIcon(who: Player, emotion: Expression) {
  const frame = document.createElement("span");
  frame.dataset.player = who;
  const motion = document.createElement("i");
  const icon = new Image();
  icon.alt = who === "M" ? "めるちゃも" : "ナギ";
  const art = cast[who];
  let mood = emotion;
  const update = (next: Expression) => {
    mood = next;
    if (art.ready) {
      icon.dataset.sheet = "";
      place(icon, sheetFace(who, mood));
    } else place(icon, fallbackFace(who, mood));
  };
  // Fall back to the original panel on a partially cached install.
  icon.onerror = () => {
    const cabinet = asset("assets/cabinet.jpg");
    if (icon.getAttribute("src") === cabinet) return;
    delete icon.dataset.sheet;
    icon.removeAttribute("style");
    icon.src = cabinet;
  };
  update(emotion);
  if (!art.ready) {
    // On a slow connection a response can change the expression before
    // the sheet decodes. Paint the current crop on the same image.
    void art.loaded.then((loaded) => {
      if (loaded && frame.isConnected) update(mood);
    });
  }
  motion.append(icon);
  frame.append(motion);
  return { frame, motion, update };
}
