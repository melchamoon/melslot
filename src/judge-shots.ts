import { asset } from "./files.ts";
import type { JudgeFrame } from "./judge-frame.ts";

function photo(name: string) {
  const wrap = document.createElement("div");
  wrap.className = name;
  const image = new Image();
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

// Keep both shots on the stage, so a new stop can interrupt a travelling wipe
// and take it straight to the next mark. Only fetch the solo after blue lands.
export function judgeShots(stage: HTMLElement, frame?: JudgeFrame) {
  const reel = frame?.sky
    ? ""
    : frame?.kind === "blue"
      ? "solo"
      : frame?.stops != null
        ? "pair"
        : "";
  stage.hidden = !reel || frame?.step === "seven";
  if (stage.dataset.reel === reel) return;
  if (reel) stage.dataset.reel = reel;
  else delete stage.dataset.reel;
  if (reel === "pair")
    stage.replaceChildren(photo("judge-count"), photo("judge-pick"));
  else if (reel === "solo") stage.replaceChildren(photo("cut-solo"));
  else stage.replaceChildren();
}
