import { $ } from "../dom.ts";
import {
  fillStartup,
  leaveStartup,
  startupScreen,
  startupSeen,
} from "../startup.ts";

/** The seconds the game takes to load, and their names on the tiles. */
export const startupLengths = { 0: "一瞬", 3: "3s", 20: "20s" };
/** Lets the bar fill up before the shortest load has faded. */
const shortest = 0.15;

/**
 * Shows the loading screen again, as if the game took that long to load. A
 * press on it or Escape ends the wait.
 */
export async function replayStartup(seconds: number) {
  if (startupScreen.isConnected) return;
  const over = new AbortController();
  const { signal } = over;
  startupScreen.classList.remove("leaving");
  fillStartup(0);
  document.body.prepend(startupScreen);
  $("cabinet").inert = true;
  const began = performance.now();
  const length = Math.max(seconds, shortest) * 1000;
  const fill = () => {
    if (signal.aborted) return;
    fillStartup(Math.min(100, ((performance.now() - began) / length) * 100));
    requestAnimationFrame(fill);
  };
  requestAnimationFrame(fill);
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
  fillStartup(100);
  $("cabinet").inert = false;
  await leaveStartup(began);
}
