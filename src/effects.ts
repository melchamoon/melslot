import { momentCues, rewardCues, stageCues } from "./sample-bank.ts";
import { stopSample, stopGainSound } from "./audio.ts";

export function stopCabinetSamples(
  reason?: "lever" | "stop" | "drive" | "sky" | "payout",
) {
  // The titles of a session ring on through its first game, but never into
  // a menu, a film or a hidden page.
  if (!reason) {
    stopSample("sessionTitle");
    stopSample("superSessionTitle");
  }
  const plain = !reason || reason === "lever";
  // The introduction can span several fast spins, but never a menu,
  // the payout lever, or a transfer into a different game.
  if (plain || reason === "sky" || reason === "payout") stopSample("sirenHigh");
  if (plain) {
    stopGainSound();
    // The blow of a title. The stages in the sky strike it through their own
    // mixer.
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
    stopSample("overlayIntroDHalf");
    stopSample("power");
    stopSample("failure");
    stopSample("session");
    stopSample("overlayResultRainbowA");
    for (const id of rewardCues) stopSample(id);
    for (const id of momentCues) stopSample(id);
    for (const id of stageCues) stopSample(id);
  }
}
