import { asset } from "./files.ts";

// Crop the original lower-panel art. The film and the reels use the same cast.
type Actor = "M" | "N" | "MN";
function portrait(speaker: Actor) {
  const faces = document.createElement("b");
  faces.dataset.speaker = speaker;
  for (const who of speaker) {
    const frame = document.createElement("span");
    const face = new Image();
    face.alt = who === "M" ? "めるちゃも" : "ナギ";
    face.src = asset("assets/cabinet.jpg");
    frame.append(face);
    faces.append(frame);
  }
  return faces;
}

const entrances = new WeakMap<HTMLElement, Animation>();
export function say(
  box: HTMLElement,
  speaker: Actor | "",
  words: string,
  enter = true,
) {
  // A new line may arrive before the old slide finishes. Cancel only the
  // bubble entrance, never an effect on the cabinet or the operation hint.
  entrances.get(box)?.cancel();
  if (!speaker) {
    box.textContent = words;
    return;
  }
  box.replaceChildren(portrait(speaker), words);
  if (
    !enter ||
    box.hidden ||
    document.hidden ||
    document.querySelector("main[data-calm]") ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return;
  const from =
    speaker === "M" ? "-0.74em 0" : speaker === "N" ? "0.74em 0" : "0 0.42em";
  const slide = box.animate(
    [
      { translate: from, opacity: 0.04 },
      { translate: "0 0", opacity: 1 },
    ],
    {
      id: "speech-enter",
      duration: 215,
      easing: "cubic-bezier(.19,.62,.32,1)",
    },
  );
  entrances.set(box, slide);
}
