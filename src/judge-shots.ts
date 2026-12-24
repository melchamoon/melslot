import { asset } from "./files.ts";
import type { JudgeFrame } from "./judge-frame.ts";

function photo(name: string) {
  const wrap = document.createElement("div");
  wrap.className = name;
  const image = new Image();
  image.className = "judge-photo";
  image.alt = "";
  wrap.hidden = true;
  wrap.append(image);
  // A stale response only affects its own detached image. Never append it
  // here, or a fast sequence of stops could bring the previous cut back.
  image.onload = () => {
    wrap.hidden = false;
  };
  image.onerror = () => wrap.remove();
  image.src = asset("assets/" + name + ".jpg");
  return wrap;
}

// Both images are ready for a stop that interrupts the previous wipe.
export function judgeShots(stage: HTMLElement, frame?: JudgeFrame) {
  const reel = frame?.stops != null ? "pair" : "";
  stage.hidden = !reel;
  if (stage.dataset.reel === reel) return;
  if (reel) stage.dataset.reel = reel;
  else delete stage.dataset.reel;
  if (reel === "pair")
    stage.replaceChildren(photo("judge-count"), photo("judge-pick"));
  else stage.replaceChildren();
}
