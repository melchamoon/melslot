import { momentCues, rewardCues, stageCues } from "./sample-bank.ts";
import { stopSample, stopGainSound } from "./audio.ts";

export function stopCabinetSamples(
  reason?: "stop" | "drive" | "sky" | "payout",
) {
  // The introduction can span several fast spins, but never a menu,
  // the payout lever, or a transfer into a different game.
  if (!reason || reason === "sky" || reason === "payout")
    stopSample("sirenHigh");
  if (!reason || reason === "payout") stopSample("overlayResultRainbowB");
  if (!reason) {
    stopGainSound();
    // The blows of a title. SKY BONUS strikes these through its own mixer.
    stopSample("skyTomMid");
    stopSample("skyTomLow");
    stopSample("skyBoom");
  }
  stopSample("reveal");
  stopSample("driveBlackout");
  // Let the short entrance chime finish even on a quick first stop.
  if (reason !== "stop") {
    stopSample("navLever");
    stopSample("rareNav");
    stopSample("moveTitle");
    stopSample("episodeHit");
    stopSample("pageTurn");
    stopSample("revivalTitle");
    stopSample("power");
    stopSample("failure");
    stopSample("session");
    stopSample("overlayResultRainbowA");
    for (const id of rewardCues) stopSample(id);
    for (const id of momentCues) stopSample(id);
    for (const id of stageCues) stopSample(id);
  }
}
