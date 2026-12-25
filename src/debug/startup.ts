import { $ } from "../dom.ts";
import { leaveStartup, startupScreen, startupSeen } from "../startup.ts";

/** The seconds the game takes to load, and their names on the tiles. */
export const startupLengths = { 0: "一瞬", 3: "3s", 20: "20s" };

/**
 * Shows the loading screen again, as if the game took that long to load. A
 * press on it or Escape ends the wait.
 */
export async function replayStartup(seconds: number) {
  if (startupScreen.isConnected) return;
  const over = new AbortController();
  const { signal } = over;
  startupScreen.classList.remove("leaving");
  document.body.prepend(startupScreen);
  $("cabinet").inert = true;
  const loaded = new Promise<void>((resolve) => {
    setTimeout(resolve, seconds * 1000);
    startupScreen.addEventListener("click", () => resolve(), { signal });
    // The keys of the cabinet would play on behind the picture.
    const hold = (event: KeyboardEvent) => {
      event.stopPropagation();
      if (event.key === "Escape") resolve();
    };
    window.addEventListener("keydown", hold, { capture: true, signal });
  });
  await Promise.all([loaded, startupSeen()]);
  over.abort();
  $("cabinet").inert = false;
  await leaveStartup();
}
