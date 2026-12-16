import { rewardCues, stageCues } from "./sample-bank.ts";
import { stopSample, stopSkyGain } from "./audio.ts";

export function stopCabinetSamples(reason?: "stop" | "drive" | "sky") {
  // The introduction can span several fast spins, but never a menu,
  // the payout lever, or a transfer into a different game.
  if (!reason || reason === "sky") stopSample("sirenHigh");
  if (!reason) stopSample("overlayResultRainbowB");
  if (!reason || reason === "drive") stopSkyGain();
  stopSample("reveal");
  stopSample("freeze");
  // Let the short entrance chime finish even on a quick first stop.
  if (reason !== "stop") {
    stopSample("power");
    stopSample("session");
    for (const id of rewardCues) stopSample(id);
    for (const id of stageCues) stopSample(id);
  }
}
