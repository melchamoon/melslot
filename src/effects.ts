import { rewardCues, stageCues } from "./sample-bank.ts";
import { stopSample, stopGainSound } from "./audio.ts";

export function stopCabinetSamples(
  reason?: "stop" | "drive" | "sky" | "payout",
) {
  // The introduction can span several fast spins, but never a menu,
  // the payout lever, or a transfer into a different game.
  if (!reason || reason === "sky" || reason === "payout")
    stopSample("sirenHigh");
  if (!reason || reason === "payout") stopSample("overlayResultRainbowB");
  if (!reason) stopGainSound();
  stopSample("reveal");
  stopSample("driveBlackout");
  // Let the short entrance chime finish even on a quick first stop.
  if (reason !== "stop") {
    stopSample("navLever");
    stopSample("rareNav");
    stopSample("moveTitle");
    stopSample("episodeHit");
    stopSample("sessionChime");
    stopSample("pageTurn");
    stopSample("revivalTitle");
    stopSample("overlayIntroDHalf");
    stopSample("power");
    stopSample("failure");
    stopSample("session");
    stopSample("overlayResultRainbowA");
    for (const id of rewardCues) stopSample(id);
    for (const id of stageCues) stopSample(id);
  }
}
