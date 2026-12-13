import { element } from "./dom.ts";
import { asset } from "./files.ts";
import type { DriveFrame, driveAction } from "./drive-frame.ts";

const deck = element("#backdrop");
const stage = document.createElement("div");
stage.id = "driveStage";
stage.setAttribute("aria-hidden", "true");
const lens = document.createElement("div");
lens.className = "drive-lens";
stage.append(lens);
for (const part of ["left", "right"]) {
  const light = document.createElement("i");
  light.className = "drive-spot " + part;
  stage.append(light);
}
function camera(name: "duet" | "flare") {
  const art = new Image();
  art.className = "drive-" + name;
  art.alt = "";
  art.decoding = "async";
  art.onload = () => art.toggleAttribute("data-ready", true);
  art.src = asset("assets/drive-" + name + ".jpg");
  lens.append(art);
}

// Close the curtain over the last 2D shot only once, when the seven
// lamps give way to the existing payout stage. No timeout gates a reel.
function exit() {
  stage.remove();
  delete stage.dataset.exit;
  delete stage.dataset.hit;
  delete stage.dataset.motion;
  delete stage.dataset.strike;
}
export function settleDriveStage() {
  if (stage.hasAttribute("data-exit")) exit();
  delete stage.dataset.hit;
  delete stage.dataset.motion;
  delete stage.dataset.strike;
}
stage.addEventListener("animationend", (e) => {
  if (
    e.animationName === "drive-curtain-out" &&
    stage.hasAttribute("data-exit")
  )
    exit();
});

export function showDriveStage(
  frame: DriveFrame | undefined,
  moving: boolean,
  hit: boolean,
  action: ReturnType<typeof driveAction>,
) {
  if (!frame || frame.phase === "payout") {
    if (!stage.isConnected) return;
    if (!moving || !frame || frame.stops) exit();
    else if (action === "lever") {
      stage.dataset.motion = "";
      stage.dataset.exit = "";
    } else if (!stage.hasAttribute("data-exit")) exit();
    return;
  }
  if (!lens.childElementCount) {
    camera("duet");
    camera("flare");
  }
  if (!stage.isConnected) deck.append(stage);
  delete stage.dataset.exit;
  // Restoring or reopening a menu isn't a camera cue. The next genuine
  // lever or stop can resume the tracking shot.
  stage.toggleAttribute(
    "data-motion",
    moving && (!!action || stage.hasAttribute("data-motion")),
  );
  stage.dataset.charge = String(frame.stops);
  stage.dataset.lane = String(frame.lane);
  stage.toggleAttribute("data-flare", frame.flare);
  if (moving && action === "stop") stage.dataset.strike = String(frame.stops);
  else if (!moving || frame.stops === 0 || frame.stops === 3)
    delete stage.dataset.strike;
  if (hit) stage.dataset.hit = frame.tier;
  else if (!moving || !frame.gain) delete stage.dataset.hit;
}
