import { element } from "./dom.ts";
import type { DriveFrame } from "./drive-frame.ts";
import { paintDrive, type Lighting } from "./drive-lights.ts";

const deck = element("#backdrop");
const stage = document.createElement("div");
stage.id = "driveStage";
stage.setAttribute("aria-hidden", "true");
const canvas = document.createElement("canvas");
canvas.width = 960;
canvas.height = 540;
const outgoing = document.createElement("canvas");
outgoing.width = canvas.width;
outgoing.height = canvas.height;
outgoing.className = "drive-outgoing";
const title = document.createElement("div");
title.className = "drive-title";
title.textContent = "DUAL DRIVE";
const label = document.createElement("strong");
label.textContent = "TOTAL";
title.append(label);
const light = document.createElement("div");
light.className = "drive-flash";
stage.append(canvas, title, light, outgoing);

let scene: Lighting | undefined;
let frame = 0;
let time = 0;
let travel = 0;
let previous = 0;
let impact = -Infinity;

function draw(now: number) {
  if (!scene) return;
  const dt = Math.min(0.1, (now - previous) / 1000);
  if (!frame || dt >= 0.03) {
    previous = now;
    time += dt;
    travel +=
      dt *
      (scene.finish
        ? 0.16
        : scene.last
          ? 1.9
          : scene.stops === 0
            ? 1.45
            : 0.82);
    const c = canvas.getContext("2d");
    if (c) paintDrive(c, scene, time, travel, (now - impact) / 1000);
  }
  if (frame) frame = requestAnimationFrame(draw);
}

export function setDriveMotion(moving: boolean) {
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
  if (!moving) {
    impact = -Infinity;
    delete stage.dataset.merge;
  }
  if (!scene) return;
  previous = performance.now();
  draw(previous);
  if (moving) frame = requestAnimationFrame(draw);
}

export function clearDriveFlash() {
  delete stage.dataset.skyFlash;
}

export function showDriveStage(
  phase: DriveFrame["phase"] | undefined,
  gain: number,
  stops: number,
  flash: 1 | 2 | undefined,
  moving: boolean,
  last: boolean,
) {
  if (phase === "drive" || phase === "finish") {
    const finish = phase === "finish";
    const merge = finish && scene && !scene.finish && moving;
    if (merge) {
      outgoing.getContext("2d")?.drawImage(canvas, 0, 0);
      stage.dataset.merge = "";
    } else if (!finish) delete stage.dataset.merge;
    if (merge || (moving && scene && !finish && stops === 3 && scene.stops < 3))
      impact = performance.now();
    else if (!scene || stops !== 3) impact = -Infinity;
    const changed =
      !scene ||
      scene.finish !== finish ||
      scene.stops !== stops ||
      scene.gain !== gain ||
      scene.last !== last;
    scene = { finish, stops, gain, last };
    if (changed || moving !== Boolean(frame)) setDriveMotion(moving);
    canvas.dataset.scene = phase;
  } else {
    scene = undefined;
    setDriveMotion(false);
    delete stage.dataset.merge;
  }
  if (!phase || (phase === "payout" && !gain)) {
    clearDriveFlash();
    stage.remove();
    return;
  }
  canvas.hidden = phase === "payout";
  title.hidden = phase !== "finish";
  const zoom = phase !== "finish" && stops && gain >= 100;
  if (zoom) stage.dataset.zoom = gain >= 300 && stops >= 2 ? "2" : "1";
  else delete stage.dataset.zoom;
  if (flash) stage.dataset.skyFlash = String(flash);
  else if (
    !moving ||
    phase === "finish" ||
    stops !== Number(stage.dataset.skyFlash)
  )
    clearDriveFlash();
  if (!stage.isConnected) deck.append(stage);
}
