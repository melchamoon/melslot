import {
  type Expression,
  type Player,
  basicMood,
  expressionFor,
} from "./expression.ts";
import { faceIcon } from "./portrait-art.ts";

type Actor = Player | "MN";
function portrait(speaker: Actor, mood: Expression, words: string) {
  const faces = document.createElement("b");
  faces.dataset.speaker = speaker;
  faces.dataset.expression = mood;
  const icons = [];
  if (speaker !== "N") icons.push(faceIcon("M", mood));
  if (speaker !== "M") icons.push(faceIcon("N", mood));
  for (const icon of icons) faces.append(icon.frame);
  return { speaker, mood, faces, icons, text: document.createTextNode(words) };
}

type Portrait = ReturnType<typeof portrait>;
const cast = new WeakMap<HTMLElement, Portrait>();
const entrances = new WeakMap<HTMLElement, Animation>();

// Let the two players tilt towards each other. Only the cropped inner
// picture moves, so the frame never crosses the bubble or its tail.
function react({ icons, mood }: Portrait) {
  const base = basicMood(mood);
  if (base === "talk") return;
  for (const [i, { motion, frame }] of icons.entries()) {
    const tilt = frame.dataset.player === "M" ? "7deg" : "-7deg";
    const pose = {
      joy: "rotate(" + tilt + ") translateY(-2%)",
      surprise: "translateY(-8%) scale(1.025)",
      focus: "translateY(1.5%) scale(1.085)",
    };
    motion.animate(
      { transform: ["none", pose[base], "none"] },
      {
        id: "speech-reaction",
        delay: i * 35,
        duration: base === "surprise" ? 225 : 315,
        easing: "ease-in-out",
      },
    );
  }
}

export function say(
  box: HTMLElement,
  speaker: Actor | "",
  words: string,
  enter = true,
  face?: Expression,
) {
  const last = cast.get(box);
  // The film also clears its caption directly between lines.
  const visible = last?.faces.parentElement === box ? last : undefined;
  const continuing = visible?.speaker === speaker;
  if (!continuing) entrances.get(box)?.cancel();
  if (!speaker) {
    cast.delete(box);
    box.textContent = words;
    return;
  }
  const mood = face ?? expressionFor(words);
  const changed = visible && visible.mood !== mood;
  const current = continuing ? visible : portrait(speaker, mood, words);
  if (continuing) {
    current.text.data = words;
    if (!changed) return;
    current.mood = mood;
    current.faces.dataset.expression = mood;
    for (const icon of current.icons) {
      for (const animation of icon.motion.getAnimations()) animation.cancel();
      icon.update(mood);
    }
  } else {
    cast.set(box, current);
    box.replaceChildren(current.faces, current.text);
  }
  if (
    !enter ||
    box.hidden ||
    document.hidden ||
    document.querySelector("main[data-calm]")
  )
    return;
  if (changed) react(current);
  if (continuing) return;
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
