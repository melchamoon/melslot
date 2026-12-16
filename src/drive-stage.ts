import { element } from "./dom.ts";
import { asset } from "./files.ts";
import type { DriveFrame } from "./drive-frame.ts";

const deck = element("#backdrop");
const stage = document.createElement("div");
stage.id = "driveStage";
stage.setAttribute("aria-hidden", "true");

function illustration(name: string) {
  const art = new Image();
  art.alt = "";
  art.className = "drive-" + name;
  art.decoding = "async";
  art.src = asset("assets/drive-" + name + ".jpg");
  return art;
}

let art: { duet: HTMLImageElement; result: HTMLImageElement } | undefined;

export function clearDriveFlash() {
  delete stage.dataset.skyFlash;
}

export function showDriveStage(
  phase: DriveFrame["phase"] | undefined,
  gain: number,
  stops: number,
  flash: 1 | 2 | undefined,
  moving: boolean,
) {
  if (!phase || (phase === "payout" && !gain)) {
    clearDriveFlash();
    stage.remove();
    return;
  }
  if (!art) {
    art = { duet: illustration("duet"), result: illustration("flare") };
    const light = document.createElement("div");
    light.className = "drive-flash";
    stage.append(art.duet, art.result, light);
  }
  art.duet.hidden = phase !== "drive";
  art.result.hidden = phase !== "finish";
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
