import { playSample, stopSample } from "./audio.ts";
import { element } from "./dom.ts";
import { storyStill } from "./verdict-still.ts";
import type { Technique } from "./engine/types.ts";
import "./styles/st-revival.css";

const titleDelay = 390;

function animate(
  node: HTMLElement,
  frames: Keyframe[],
  delay: number,
  duration: number,
) {
  node.animate(frames, { delay, duration, fill: "both", easing: "ease-out" });
}

export function startRevival(prior: Technique, finish: () => void) {
  const layer = document.createElement("div");
  layer.className = "st-revival";
  const art = document.createElement("div");
  const still = storyStill(prior, document.baseURI, "fail");
  art.style.backgroundImage = storyStill(prior, document.baseURI, "close");
  layer.append(art);
  animate(art, [{ opacity: 0 }, { opacity: 1 }], 260, 260);
  for (let i = 0; i < 18; i++) {
    const strip = document.createElement("div");
    strip.style.backgroundImage = i % 2 ? still : art.style.backgroundImage;
    strip.style.clipPath =
      "inset(" + i * 5.55 + "% 0 " + (94.4 - i * 5.55) + "% 0)";
    animate(
      strip,
      [
        { translate: "0 0" },
        { translate: "-22% 0" },
        { translate: "6% 0" },
        { translate: "-100% 0" },
      ],
      (i % 4) * 49,
      540,
    );
    layer.append(strip);
  }
  const title = document.createElement("b");
  title.textContent = "今のはノーカン！";
  layer.append(title);
  animate(
    title,
    [
      { opacity: 0, translate: "0 6cqw", scale: 0.56 },
      { opacity: 1, translate: "0 0", scale: 1 },
    ],
    titleDelay,
    195,
  );
  element(".lcd").append(layer);
  playSample("reveal");
  const chime = window.setTimeout(() => playSample("revivalTitle"), titleDelay);
  const timer = window.setTimeout(() => {
    layer.remove();
    finish();
  }, 1200);
  return () => {
    clearTimeout(chime);
    clearTimeout(timer);
    stopSample("revivalTitle");
    layer.remove();
  };
}
