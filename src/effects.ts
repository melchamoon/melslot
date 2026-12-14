import { rewardCues, stageCues } from "./sample-bank.ts";
import { stopSample } from "./audio.ts";

export function stopCabinetSamples(reason?: "stop" | "drive") {
  // The introduction can span several fast spins, but never a menu,
  // the payout lever, or a transfer into a different game.
  if (!reason) stopSample("sirenHigh");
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
