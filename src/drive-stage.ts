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

export function showDriveStage(phase: DriveFrame["phase"] | undefined) {
  if (phase !== "drive" && phase !== "finish") {
    stage.remove();
    return;
  }
  if (!art) {
    art = { duet: illustration("duet"), result: illustration("flare") };
    stage.append(art.duet, art.result);
  }
  art.duet.hidden = phase === "finish";
  art.result.hidden = phase !== "finish";
  if (!stage.isConnected) deck.append(stage);
}
